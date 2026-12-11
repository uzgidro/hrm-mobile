// Pure helpers of the doctor's own lists (procedures, phrases) and the «prescribe several» window.
import type { BulkItem, MyPhrase, MyProcedure, PhraseField } from '../types2';

const fold = (s: string) => s.toLocaleLowerCase();
export const filterByText = <T,>(rows: T[], text: string, pick: (r: T) => string): T[] => {
  const q = fold(text.trim());
  return q ? rows.filter((r) => fold(pick(r)).includes(q)) : rows;
};

export const MAX_BULK = 20;
export const PHRASE_CHIPS = 6;

/** Phrases of one field, most used first, `limit` of them visible and the rest behind «Yana». */
export function phraseChips(all: MyPhrase[] | null | undefined, field: PhraseField, expanded: boolean, limit = PHRASE_CHIPS): { shown: MyPhrase[]; more: number } {
  const rows = (all ?? []).filter((p) => p.field === field).sort((a, b) => b.used_count - a.used_count || b.id - a.id);
  return expanded ? { shown: rows, more: 0 } : { shown: rows.slice(0, limit), more: Math.max(0, rows.length - limit) };
}

/** A tap appends the sentence: separated by a space, a missing full stop is not invented. */
export function appendPhrase(current: string, text: string, max?: number): string {
  const base = current.trimEnd();
  const out = base ? `${base} ${text.trim()}` : text.trim();
  return max && out.length > max ? current : out;
}

/** «+ Saqlash» is offered when the typed text is long enough (the server wants 2..500) and not saved already. */
export function canSavePhrase(text: string, all: MyPhrase[] | null | undefined, field: PhraseField): boolean {
  const t = text.trim();
  return t.length >= 2 && t.length <= 500 && !(all ?? []).some((p) => p.field === field && p.text.trim() === t);
}

export type Ticked = { sessions: string };
export type TypedItem = { name: string; sessions: string; remember: boolean; time_text?: string; place?: string; notes?: string };
/** Sessions text -> 1..100 or null. */
export function sessionsOf(v: string): number | null {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : null;
}

/**
 * Items of the bulk request: every ticked preset (with its own session count) and the typed one. `error` names the
 * first problem so the window can say it in words; an empty selection is an error too.
 */
export function buildBulk(
  presets: MyProcedure[], ticked: Record<number, Ticked>, typed: TypedItem | null, start: string,
): { items: BulkItem[]; error: 'none' | 'sessions' | 'name' | 'tooMany' | null } {
  const items: BulkItem[] = [];
  for (const p of presets) {
    const t = ticked[p.id];
    if (!t) continue;
    const n = sessionsOf(t.sessions);
    if (n === null) return { items: [], error: 'sessions' };
    items.push({
      preset_id: p.id, name: p.name, sessions_total: n, start_date: start,
      ...(p.time_text ? { time_text: p.time_text } : {}), ...(p.place ? { place: p.place } : {}), ...(p.notes ? { notes: p.notes } : {}),
    });
  }
  if (typed && (typed.name.trim() || typed.sessions.trim() !== '' )) {
    if (typed.name.trim().length >= 2) {
      const n = sessionsOf(typed.sessions);
      if (n === null) return { items: [], error: 'sessions' };
      items.push({
        name: typed.name.trim(), sessions_total: n, start_date: start,
        ...(typed.time_text?.trim() ? { time_text: typed.time_text.trim() } : {}), ...(typed.place?.trim() ? { place: typed.place.trim() } : {}), ...(typed.notes?.trim() ? { notes: typed.notes.trim() } : {}),
        ...(typed.remember ? { remember: true } : {}),
      });
    } else if (typed.name.trim()) {
      return { items: [], error: 'name' };
    }
  }
  if (items.length === 0) return { items, error: 'none' };
  if (items.length > MAX_BULK) return { items: [], error: 'tooMany' };
  return { items, error: null };
}
