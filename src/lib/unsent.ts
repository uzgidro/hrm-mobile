// Work that has not reached the server yet, kept on the phone or tablet: a recording whose text has
// not come back, the text of an unfinished form, and today's visit list (so that the desk opens
// without a connection). It survives a lost connection, a closed app and a dead battery. Port of v2
// `lib/unsent`, on top of `formDraft`: the files lie in the signed-in person's own folder.
//
// ⚠️ These are medical data: seen only by the account that made them, removed as soon as the server
// has them, on sign-out, and after three days.
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import type { AxiosError } from 'axios';
import type { UploadFile } from '@/api/formFile';
import { getDraftOwner, loadDraft, ownerDir, saveDraft, clearDraft } from './formDraft';

export type UnsentKind = 'clip' | 'draft' | 'cache';
export interface Unsent {
  id: string;
  kind: UnsentKind;
  /** What it belongs to, e.g. `sanatorium|visit:15|complaint`. */
  key: string;
  at: number;
  value?: unknown;
  /** A draft the person has already submitted: to be sent without asking again. */
  ready?: boolean;
  title?: string;
  /** What a list needs to show the draft and to open it (never the text itself). */
  about?: unknown;
  audio?: StoredAudio;
}
interface StoredAudio {
  /** File in the owner's folder. iOS moves the folder with every update, so the full path is never stored. */
  file?: string;
  /** Only where it could not be moved there (and on the web): the place it was recorded to. */
  uri?: string;
  name: string;
  mimeType?: string;
}

export const INDEX = 'unsent';
export const CLIP_FILES = /^clip-/;
const MAX_AGE_MS = 3 * 24 * 3600_000;

/** The truth while the app runs; the disk is its copy (a full disk must not lose what is on the screen). */
let box: { owner: string; items: Unsent[] } | null = null;
let chain: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();

/** One after another: two fields write to the same index. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const run = chain.then(work, work);
  chain = run.catch(() => undefined);
  return run;
}

async function load(): Promise<Unsent[] | null> {
  const owner = getDraftOwner();
  if (!owner) return null;
  if (box?.owner !== owner) {
    const stored = await loadDraft<Unsent[]>(INDEX);
    const all = Array.isArray(stored) ? stored : [];
    const old = Date.now() - MAX_AGE_MS;
    box = { owner, items: all.filter((x) => x.at >= old) };
    for (const x of all) if (x.at < old) await deleteAudio(x.audio);
  }
  return box.items;
}

async function change(next: (items: Unsent[]) => Unsent[]): Promise<void> {
  await inTurn(async () => {
    const items = await load();
    if (!items || !box) return;
    box.items = next(items);
    if (box.items.length) await saveDraft(INDEX, box.items);
    else await clearDraft(INDEX);
  });
  listeners.forEach((fn) => fn());
}

export async function putUnsent(item: Omit<Unsent, 'at'> & { at?: number }): Promise<void> {
  const full: Unsent = { at: Date.now(), ...item };
  await change((all) => [...all.filter((x) => x.id !== full.id), full]);
}

export async function removeUnsent(id: string): Promise<void> {
  const gone = (await inTurn(load))?.find((x) => x.id === id);
  if (!gone) return;
  await change((all) => all.filter((x) => x.id !== id));
  await deleteAudio(gone.audio);
}

/** The signed-in person's items whose key starts with `prefix`, oldest first. */
export async function listUnsent(kind: UnsentKind, prefix: string): Promise<Unsent[]> {
  const all = (await inTurn(load)) ?? [];
  return all.filter((x) => x.kind === kind && x.key.startsWith(prefix)).sort((a, b) => a.at - b.at);
}

export async function dropUnsent(kind: UnsentKind, prefix: string): Promise<void> {
  for (const x of await listUnsent(kind, prefix)) await removeUnsent(x.id);
}

/** Recordings and texts a sign-out would destroy. */
export const countUnsent = async (): Promise<number> =>
  (await listUnsent('clip', '')).length + (await listUnsent('draft', '')).length;

/** After a sign-out (the folder itself is cleared by `clearOwnerDrafts`) — also used by tests. */
export function forgetUnsent(): void {
  box = null;
  listeners.forEach((fn) => fn());
}

/** The list, kept up to date while the component is on the screen. */
export function useUnsent(kind: UnsentKind, prefix: string): Unsent[] {
  const [rows, setRows] = useState<Unsent[]>([]);
  useEffect(() => {
    let live = true;
    const read = () => void listUnsent(kind, prefix).then((r) => live && setRows(r));
    read();
    listeners.add(read);
    return () => {
      live = false;
      listeners.delete(read);
    };
  }, [kind, prefix]);
  return rows;
}

// ── Audio ──
/** Moves a fresh recording out of the cache folder, which the system may empty at any time. */
export async function keepAudio(id: string, file: UploadFile): Promise<StoredAudio> {
  const meta = { name: file.name, mimeType: file.mimeType };
  const owner = getDraftOwner();
  if (!owner) return { ...meta, uri: file.uri };
  try {
    if (Platform.OS === 'web') return { ...meta, uri: await dataUrl(file.uri) };
    const { fs, dir } = await ownerDir(owner);
    const name = `clip-${id}.${file.name.split('.').pop()}`;
    await new fs.File(file.uri).move(new fs.File(dir, name));
    return { ...meta, file: name };
  } catch {
    return { ...meta, uri: file.uri };
  }
}

export async function audioFile(a: StoredAudio): Promise<UploadFile> {
  const owner = getDraftOwner();
  if (!a.file || !owner) return { uri: a.uri ?? '', name: a.name, mimeType: a.mimeType };
  const { fs, dir } = await ownerDir(owner);
  return { uri: new fs.File(dir, a.file).uri, name: a.name, mimeType: a.mimeType };
}

async function deleteAudio(a: StoredAudio | undefined): Promise<void> {
  if (!a || Platform.OS === 'web') return;
  try {
    const { uri } = await audioFile(a);
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system') as typeof import('expo-file-system');
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // The folder is cleared on sign-out anyway.
  }
}

async function dataUrl(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  URL.revokeObjectURL(uri);
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

// ── Connection ──
/** No answer, or an answer that says nothing about the request itself: worth repeating later. */
export function isTemporary(err: unknown): boolean {
  const e = err as AxiosError | undefined;
  if (e?.code === 'ERR_CANCELED') return false;
  const status = e?.response?.status;
  return !status || [401, 408, 425, 429, 502, 503, 504].includes(status);
}

const RETRY_MS = 10_000;

/** Calls `fn` every few seconds while `on`, and at once when the app comes back to the front. */
export function useRetry(on: boolean, fn: () => void): void {
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => {
    if (!on) return undefined;
    const go = () => {
      if (AppState.currentState === 'active' || Platform.OS === 'web') ref.current();
    };
    const timer = setInterval(go, RETRY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') ref.current();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [on]);
}
