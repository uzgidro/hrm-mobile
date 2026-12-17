// The sex a name tells about: the same rule as `sex_of_name` on the server (services/sanatorium_names.py), so the form
// shows beforehand what the server would think. Latin and Cyrillic, any apostrophe.
import { foldText } from '@/utils/searchFold';

export type Sex = 'm' | 'f';

/** The patronymic decides first (a surname is often written in the wrong form); '' = the name does not say. */
export function sexOfName(name: string | null | undefined): Sex | '' {
  const words = foldText(name).split(/[^a-z0-9]+/).filter(Boolean);
  for (const w of words.slice(1)) {
    if (/^(qizi|kizi|gizi)$/.test(w) || (w.length > 5 && /(ovna|evna|ichna)$/.test(w))) return 'f';
    if (/^(ogli|ugli|oglu)$/.test(w) || (w.length > 5 && /(ovich|evich)$/.test(w))) return 'm';
  }
  for (const w of words) {
    if (w.length > 4 && /(ova|eva)$/.test(w)) return 'f';
    if (w.length > 4 && /(ov|ev)$/.test(w)) return 'm';
  }
  return '';
}

/** What the card says, else what the name says. */
export const sexOf = (g: { gender?: string | null; full_name?: string | null }): Sex | '' =>
  g.gender === 'm' || g.gender === 'f' ? g.gender : sexOfName(g.full_name);
