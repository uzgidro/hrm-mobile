// SEARCH, files, windows and copies: called from the few shared places these pass through.
import type { InternalAxiosRequestConfig } from 'axios';
import { clean } from './mask';
import { actionOwner, currentPage, dropQueued, track } from './queue';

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

/** Tests only. */
export function __resetSearches(): void {
  seen.clear();
  last = null;
}
