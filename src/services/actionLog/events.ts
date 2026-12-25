// SEARCH, files, windows and copies: called from the few shared places these pass through.
import type { InternalAxiosRequestConfig } from 'axios';
import i18n from '@/i18n';
import { clean } from './mask';
import { actionOwner, currentPage, dropQueued, lastPress, track } from './queue';
import { isSensitive } from './sensitive';

const SEARCH_EVERY_MS = 60_000;
/** «ali» then «aliy» within this time is one search still being typed. */
const TYPING_MS = 3000;

const seen = new Map<string, number>();
let last: { where: string; query: string; at: number } | null = null;

export function trackSearch(config: Pick<InternalAxiosRequestConfig, 'url' | 'params'>): void {
  try {
    if (actionOwner() == null) return;
    const p = (config.params ?? {}) as Record<string, unknown>;
    const raw = p.search ?? p.q ?? p.query;
    if (typeof raw !== 'string') return;
    const query = clean(raw, 100);
    if (!query || raw.trim().length < 2) return;
    // A list and its counters ask with the same term: one search.
    const where = (config.url ?? '').split('?')[0]!.replace(/^https?:\/\/[^/]+/, '').replace(/^\/+/, '').replace(/\/(stats|summary|count)$/, '');
    const now = Date.now();
    const key = `${actionOwner()} ${where} ${query.toLowerCase()}`;
    if (now - (seen.get(key) ?? -SEARCH_EVERY_MS) < SEARCH_EVERY_MS) return;
    seen.set(key, now);
    const prev = last;
    if (prev && prev.where === where && now - prev.at < TYPING_MS && query.startsWith(prev.query)) {
      dropQueued((e) => e.event === 'SEARCH' && e.data?.where === where && e.data.query === prev.query);
    }
    last = { where, query, at: now };
    asked.set(query.toLowerCase(), now);
    track('SEARCH', { target: query, data: { query, where } });
  } catch {
    /* the request goes on regardless */
  }
}

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|heic|svg)$/i;
const FILE = /\.(pdf|docx?|xlsx?|pptx?|csv|txt|rtf|odt|zip|rar|7z|mp4|mov|mp3|m4a|wav|apk)$/i;

/** The bare file name of a link: a query string may carry a signed token. */
export function fileName(url: string): string {
  const path = url.split(/[?#]/)[0] ?? '';
  const name = path.slice(path.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** A link handed to the system: journalled when it is a file (phone numbers and sites are not). */
export function trackOpen(url: unknown): void {
  if (typeof url !== 'string' || !/^(https?|file|content|blob):/i.test(url)) return;
  const name = fileName(url);
  if (IMAGE.test(name)) track('IMAGE_OPEN', { target: name });
  else if (FILE.test(name)) track('FILE_OPEN', { target: name });
}

export const trackFile = (name: string | null | undefined) => track('FILE_OPEN', { target: name });
export const trackImage = (name: string | null | undefined) => track('IMAGE_OPEN', { target: name });
export const trackDownload = (name: string) => track('DOWNLOAD', { target: name });
export const trackPrint = () => track('PRINT', { target: currentPage().title });
export const trackCopy = (length?: number, target?: string) =>
  track('COPY', { target, ...(length === undefined ? {} : { data: { length } }) });
export const trackWindow = (title: string | null | undefined) => track('WINDOW_OPEN', { target: title });

/** A press that sends a form happens shortly before its request. */
const SUBMIT_WITHIN_MS = 3000;
/** Requests the app makes on its own, whatever was pressed. */
const OWN_REQUESTS = /(^|\/)(auth|audit-logs|push|push-tokens|device-tokens?|refresh|token)(\/|$)/;
let sent: unknown = null;

/** SUBMIT: the first write request after a pressed button, named after that button. */
export function trackSubmit(config: Pick<InternalAxiosRequestConfig, 'url' | 'method'>): void {
  try {
    const press = lastPress();
    if (!press || press === sent || press.kind !== 'button' || Date.now() - press.at > SUBMIT_WITHIN_MS) return;
    if (!/^(post|put|patch)$/i.test(config.method ?? '') || OWN_REQUESTS.test((config.url ?? '').split('?')[0]!)) return;
    sent = press;
    track('SUBMIT', { target: press.target });
  } catch {
    /* the request goes on regardless */
  }
}

/** A search the phone does by itself (no request) is journalled once the typing pauses. */
export const TYPED_PAUSE_MS = 1500;
const asked = new Map<string, number>();
let typing: ReturnType<typeof setTimeout> | null = null;

export function trackTyped(value: string): void {
  if (typing) clearTimeout(typing);
  typing = null;
  const query = clean(value, 100);
  if (actionOwner() == null || !query || value.trim().length < 2) return;
  const at = Date.now();
  const page = { ...currentPage() };
  if (isSensitive(page.path)) return;
  typing = setTimeout(() => {
    typing = null;
    // The server search for the same words has already been journalled.
    if ((asked.get(query.toLowerCase()) ?? 0) >= at) return;
    track('SEARCH', { page, target: query, data: { query } });
  }, TYPED_PAUSE_MS);
}

export function trackFilter(target: string, changes: Record<string, [string, string]>): void {
  if (Object.keys(changes).length) track('FILTER', { target, data: { changes } });
}

export const trackChoice = (field: string, value: string) => track('CHOICE', { target: field, data: { value } });

export const trackDrag = (what: string | undefined, position: number) =>
  track('DRAG', { target: what, place: i18n.t('auditLog.dragPlace', { n: position }) });

export const trackScan = () => track('CLICK', { target: i18n.t('auditLog.qrScanned'), data: { kind: 'other' } });

export function trackNotification(title: string | null | undefined, route: string | null): void {
  const word = i18n.t('auditLog.notification');
  // The title of a medical or sanatorium notice tells as much as its screen.
  const named = title && !(route && isSensitive(route));
  track('CLICK', { target: named ? `${word}: ${title}` : word, data: { kind: 'other' } });
}

export type PickedFile = { name?: string | null; size?: number | null };

/** FILE_PICK under the label of what was pressed to open the picker. */
export function trackFiles(files: PickedFile[], field = lastPress()?.target): void {
  if (!files.length) return;
  const names = files.map((f) => f.name).filter((n): n is string => !!n).slice(0, 5);
  const bytes = files.reduce((sum, f) => sum + (f.size ?? 0), 0);
  track('FILE_PICK', {
    target: field,
    data: { names, count: files.length, ...(bytes ? { size_kb: Math.round(bytes / 1024) } : {}) },
  });
}

/** Video: `play` when it opens, `end` with the time spent when it is closed. */
export function trackMedia(name: string): () => void {
  const page = { ...currentPage() };
  const since = Date.now();
  track('MEDIA', { page, target: name, data: { action: 'play' } });
  return () => track('MEDIA', { page, target: name, data: { action: 'end', seconds: Math.round((Date.now() - since) / 1000) } });
}

/** While the system's picker or camera is up the app is in the background, not left. */
let picking = 0;
export const isPicking = () => picking > 0;
export async function whilePicking<T>(work: () => Promise<T>): Promise<T> {
  picking += 1;
  try {
    return await work();
  } finally {
    // The app is reported active a moment after the picker answers.
    setTimeout(() => (picking = Math.max(0, picking - 1)), 1000);
  }
}

/** Tests only. */
export function __resetSearches(): void {
  seen.clear();
  asked.clear();
  last = null;
  sent = null;
  picking = 0;
  if (typing) clearTimeout(typing);
  typing = null;
}
