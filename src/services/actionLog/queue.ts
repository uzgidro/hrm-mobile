// The action journal's outbox (`POST /audit-logs/actions`). Events collect in memory, go out every
// few seconds in batches, and are kept on disk per user, so what was done offline or just before
// the app was killed is sent later, and never under somebody else's token.
//
// It talks to the server with a bare `fetch`: the shared axios client refreshes and signs people
// out on a 401, which telemetry must never do. Nothing here throws into the UI.
import { getAccessToken } from '@/api/authToken';
import { addBranch } from '@/api/branchScope';
import { API_BASE_URL } from '@/constants';
import { captionOnly, captionPlace, isSensitive } from './sensitive';
import { clean } from './mask';
import { readEvents, writeEvents } from './store';

export type ActionEventName =
  | 'PAGE_OPEN' | 'PAGE_LEAVE' | 'CLICK' | 'INPUT' | 'SEARCH' | 'WINDOW_OPEN'
  | 'IMAGE_OPEN' | 'FILE_OPEN' | 'DOWNLOAD' | 'PRINT' | 'COPY' | 'FILTER' | 'SUBMIT' | 'CHOICE'
  | 'FILE_PICK' | 'MEDIA' | 'AWAY' | 'NOTICE' | 'DRAG' | 'SHORTCUT';

export type ActionEvent = {
  event: ActionEventName;
  at: number;
  page: string;
  title: string;
  target?: string;
  place?: string;
  data?: Record<string, unknown>;
};

type Queued = ActionEvent & { id: string };

export const ACTIONS_URL = 'audit-logs/actions';
export const FLUSH_MS = 5000;
export const FLUSH_AT = 40;
export const BATCH = 100;
export const CAP = 1000;
export const MAX_BACKOFF_MS = 5 * 60_000;
const SEND_TIMEOUT_MS = 15_000;
const PERSIST_MS = 2000;

let owner: number | null = null;
let items: Queued[] = [];
let loaded: Promise<void> = Promise.resolve();
let sending: Promise<void> | null = null;
/** An older server has no such endpoint: stay quiet until the next start. */
let stopped = false;
let failures = 0;
let retryAt = 0;
/** The token the server refused: wait for the app's own refresh to replace it. */
let refusedToken: string | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let seq = 0;

let page = { path: '/', title: '' };
export const currentPage = () => page;
export function setCurrentPage(path: string, title: string): void {
  page = { path, title };
}

export const actionOwner = () => owner;

/** The latest button-like press: what a form send or a file pick that follows is named after. */
let pressed: { target?: string; kind: string; at: number } | null = null;
export const notePress = (target: string | undefined, kind: string) => {
  pressed = { target, kind, at: Date.now() };
};
export const lastPress = () => pressed;

/** On private screens these events may name things only by the app's own captions. */
const CAPTION_ONLY = new Set<ActionEventName>([
  'CLICK', 'INPUT', 'WINDOW_OPEN', 'CHOICE', 'FILTER', 'SUBMIT', 'DRAG', 'NOTICE', 'MEDIA', 'FILE_PICK', 'IMAGE_OPEN', 'FILE_OPEN',
]);
/** ...and these fields of their data are never sent from there. */
const PRIVATE_DATA = ['value', 'changes', 'names', 'checked'];

const withoutPrivate = (data: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(data).filter(([k]) => !PRIVATE_DATA.includes(k)));

const cap = (list: Queued[]) => (list.length > CAP ? list.slice(list.length - CAP) : list);
const isQueued = (e: unknown): e is Queued =>
  !!e && typeof e === 'object' && typeof (e as Queued).event === 'string' && typeof (e as Queued).id === 'string';

export function persistNow(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
  const id = owner;
  if (id == null) return;
  // Not before the stored events are read, or they would be overwritten.
  void loaded.then(() => {
    if (owner === id) writeEvents(id, items);
  });
}

function persistSoon(): void {
  if (!persistTimer) persistTimer = setTimeout(persistNow, PERSIST_MS);
}

function scheduleFlush(): void {
  if (flushTimer || stopped || owner == null) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flush().then(() => {
      if (items.length) scheduleFlush();
    });
  }, FLUSH_MS);
}

/** Whose events these are from now on (`null`: nobody is signed in, nothing is recorded). */
export function setActionOwner(userId: number | null): Promise<void> {
  if (userId === owner) return loaded;
  if (owner != null) writeEvents(owner, items);
  owner = userId;
  items = [];
  refusedToken = null;
  failures = 0;
  retryAt = 0;
  if (userId == null) {
    loaded = Promise.resolve();
    return loaded;
  }
  loaded = readEvents(userId).then((stored) => {
    if (owner !== userId) return;
    items = cap([...stored.filter(isQueued), ...items]);
    if (items.length) scheduleFlush();
  });
  return loaded;
}

export type TrackInput = {
  target?: string | null;
  place?: string | null;
  data?: Record<string, unknown>;
  /** Defaults to the screen that is open now. */
  page?: { path: string; title: string };
  at?: number;
};

export function track(event: ActionEventName, input: TrackInput = {}): void {
  try {
    if (owner == null) return;
    const where = input.page ?? page;
    const item: Queued = {
      id: `${Date.now().toString(36)}-${(seq += 1)}`,
      event,
      at: input.at ?? Date.now(),
      page: where.path,
      title: where.title.slice(0, 160),
    };
    const guarded = isSensitive(where.path) && CAPTION_ONLY.has(event);
    const target = clean(guarded ? captionOnly(input.target) : input.target);
    const place = clean(guarded ? captionPlace(input.place) : input.place);
    if (target) item.target = target;
    if (place) item.place = place;
    if (input.data) item.data = guarded ? withoutPrivate(input.data) : input.data;
    items = cap([...items, item]);
    persistSoon();
    if (items.length >= FLUSH_AT) void flush();
    else scheduleFlush();
  } catch {
    /* telemetry never breaks the app */
  }
}

/** Takes back a queued event that a newer one makes pointless (a search typed further). */
export function dropQueued(match: (e: ActionEvent) => boolean): void {
  if (!sending) items = items.filter((e) => !match(e));
}

async function send(userId: number, keepalive: boolean): Promise<void> {
  await loaded;
  while (owner === userId && items.length && !stopped && Date.now() >= retryAt) {
    const token = await getAccessToken();
    // The owner may have changed while the token was read.
    if (!token || token === refusedToken || owner !== userId) return;
    const batch = items.slice(0, BATCH);
    const branch = await addBranch({ method: 'post', url: ACTIONS_URL, headers: {} } as never);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), SEND_TIMEOUT_MS);
    let status = 0;
    try {
      const res = await fetch(`${API_BASE_URL}/${ACTIONS_URL}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
          ...((branch as { headers?: Record<string, string> }).headers ?? {}),
        },
        // `sent_at` lets the server correct a phone clock that is off.
        body: JSON.stringify({ source: 'mobile', sent_at: Date.now(), events: batch.map(({ id: _id, ...e }) => e) }),
        signal: abort.signal,
        keepalive,
      });
      status = res.status;
    } catch {
      status = 0;
    } finally {
      clearTimeout(timer);
    }

    if (status === 401) {
      refusedToken = token;
      return;
    }
    if (status === 404 || status === 405) {
      stopped = true;
      return;
    }
    if (status === 0 || status === 429 || status >= 500) {
      failures += 1;
      retryAt = Date.now() + Math.min(FLUSH_MS * 2 ** (failures - 1), MAX_BACKOFF_MS);
      return;
    }
    // Accepted, or refused for good (400/403/422): either way this batch is done with.
    failures = 0;
    refusedToken = null;
    const done = new Set(batch.map((e) => e.id));
    if (owner === userId) {
      items = items.filter((e) => !done.has(e.id));
      writeEvents(userId, items);
    } else {
      // Signed out while it was on the way: do not send it again next time.
      const kept = (await readEvents(userId)).filter((e) => isQueued(e) && !done.has(e.id));
      writeEvents(userId, kept);
    }
  }
}

export function flush({ keepalive = false }: { keepalive?: boolean } = {}): Promise<void> {
  if (sending) return sending;
  const id = owner;
  if (id == null || stopped) return Promise.resolve();
  sending = send(id, keepalive)
    .catch(() => {})
    .finally(() => {
      sending = null;
    });
  return sending;
}

/**
 * Sign-out, while the token still works: one attempt to send, then the queue is wiped. With
 * `keep` (the session was refused, not left) it waits on disk for this person's next sign-in.
 */
export async function endActionSession(keep = false, waitMs = 2000): Promise<void> {
  const id = owner;
  if (id == null) return;
  try {
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([
      flush(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, waitMs);
      }),
    ]);
    if (timer) clearTimeout(timer);
  } finally {
    if (!keep && owner === id) items = [];
    void setActionOwner(null);
    if (!keep) writeEvents(id, []);
  }
}

/** Tests only. */
export function __resetActionQueue(): void {
  if (flushTimer) clearTimeout(flushTimer);
  if (persistTimer) clearTimeout(persistTimer);
  flushTimer = persistTimer = null;
  owner = null;
  items = [];
  loaded = Promise.resolve();
  sending = null;
  stopped = false;
  failures = 0;
  retryAt = 0;
  refusedToken = null;
  pressed = null;
  page = { path: '/', title: '' };
}

/** Tests only. */
export const __queued = () => items.map(({ id: _id, ...e }) => e);
