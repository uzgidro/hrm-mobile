// On the medical and sanatorium screens a name, a chosen option or a verdict is itself a secret, and
// in the assistant the texts on screen are the conversation. There only the app's own captions (the
// ones in the dictionary) may name what was pressed; anything else stays unnamed.
import i18n from 'i18next';

const SENSITIVE = /^\/(medical|sihatgoh|sanatorium|assistant)/;

export const isSensitive = (path: string) => SENSITIVE.test(path);

let captions: { lang: string; set: Set<string> } | null = null;

function collect(node: unknown, into: Set<string>): Set<string> {
  if (typeof node === 'string') into.add(node.trim());
  else if (node && typeof node === 'object') for (const v of Object.values(node)) collect(v, into);
  return into;
}

function isCaption(text: string): boolean {
  if (captions?.lang !== i18n.language) {
    const set = new Set<string>();
    // The fallback language too: a key not translated yet is drawn in it.
    for (const lang of new Set([i18n.language, 'uz-Latn'])) collect(i18n.getDataByLanguage(lang), set);
    captions = { lang: i18n.language, set };
  }
  // «Yangi (3)» is the caption «Yangi» with its counter.
  return captions.set.has(text.trim()) || captions.set.has(text.replace(/[\s·(]*\d+\)?\s*$/, '').trim());
}

export const captionOnly = (text: string | null | undefined): string | undefined =>
  text && isCaption(text) ? text : undefined;

/** «Oyna: title / section»: each part is kept only when it is a caption. */
export function captionPlace(place: string | null | undefined): string | undefined {
  if (!place) return undefined;
  const parts = place.split(' / ').map((part) => {
    if (captionOnly(part)) return part;
    const at = part.indexOf(': ');
    if (at < 0) return part === 'Oyna' ? part : undefined;
    return captionOnly(part.slice(at + 2)) ? part : part.slice(0, at);
  });
  return parts.filter(Boolean).join(' / ') || undefined;
}
