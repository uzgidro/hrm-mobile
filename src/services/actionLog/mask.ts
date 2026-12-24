// The last line of defence before a label leaves the phone (the server masks again).
const PHONE = /\+\d[\d ()-]{7,}\d/g;
const DIGITS = /\d{7,}/g;
/** Push tokens, API keys and the like: no human label is one unbroken run this long. */
const TOKEN = /[A-Za-z0-9_-]{32,}/g;

export function mask(text: string): string {
  return text.replace(PHONE, '***').replace(DIGITS, '***').replace(TOKEN, '***');
}

/** One line, masked, at most `max` characters; `undefined` when nothing is left. */
export function clean(text: string | null | undefined, max = 200): string | undefined {
  if (!text) return undefined;
  const s = mask(text.replace(/\s+/g, ' ').trim());
  if (!s) return undefined;
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
