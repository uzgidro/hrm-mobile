// Pure helpers of the doctor's own lists (procedures, phrases) and the «prescribe several» window.
import type { BulkItem, MyPhrase, MyProcedure, PhraseField, ScheduleWish } from '../types2';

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

export type Wish = { room?: number | null; time?: string; perDay?: number };
export type Ticked = { sessions: string } & Wish;
export type TypedItem = { name: string; sessions: string; remember: boolean; time_text?: string; place?: string; notes?: string } & Wish;
/** Sessions text -> 1..100 or null. */
export function sessionsOf(v: string): number | null {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 1 && n <= 100 ? n : null;
}
/** `9:30` / `09:30` -> `09:30`; anything else null. */
export function timeOf(v: string | undefined): string | null {
  const m = /^(\d{1,2})[:.](\d{2})$/.exec((v ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  return h <= 23 && Number(m[2]) <= 59 ? `${String(h).padStart(2, '0')}:${m[2]}` : null;
}
const wishOf = (w: Wish): ScheduleWish | null =>
  w.room ? { room_id: w.room, per_day: w.perDay ?? 1, ...(timeOf(w.time) ? { preferred_time: timeOf(w.time)! } : {}) } : null;

/**
 * Items of the bulk request: every ticked row (with its own session count) and the typed one. `wishes` is aligned with
 * `items` (a cabinet chosen = a place in the schedule). The reception sends neither `preset_id` nor `remember`.
 * `error` names the first problem; an empty selection is an error too.
 */
export function buildBulk(
  presets: MyProcedure[], ticked: Record<number, Ticked>, typed: TypedItem | null, start: string, reception = false,
): { items: BulkItem[]; wishes: (ScheduleWish | null)[]; error: 'none' | 'sessions' | 'name' | 'tooMany' | 'time' | null } {
  const items: BulkItem[] = [];
  const wishes: (ScheduleWish | null)[] = [];
  const bad = (error: 'sessions' | 'name' | 'time') => ({ items: [] as BulkItem[], wishes: [] as (ScheduleWish | null)[], error });
  const timeBad = (w: Wish) => !!w.room && !!(w.time ?? '').trim() && timeOf(w.time) === null;
  for (const p of presets) {
    const t = ticked[p.id];
    if (!t) continue;
    const n = sessionsOf(t.sessions);
    if (n === null) return bad('sessions');
    if (timeBad(t)) return bad('time');
    items.push({
      ...(reception ? {} : { preset_id: p.id }), name: p.name, sessions_total: n, start_date: start,
      // A chosen cabinet decides the place and the time: the guest must not be told two different ones.
      ...(p.time_text && !t.room ? { time_text: p.time_text } : {}), ...(p.place && !t.room ? { place: p.place } : {}), ...(p.notes ? { notes: p.notes } : {}),
    });
    wishes.push(wishOf(t));
  }
  if (typed && typed.name.trim()) {
    if (typed.name.trim().length < 2) return bad('name');
    const n = sessionsOf(typed.sessions);
    if (n === null) return bad('sessions');
    if (timeBad(typed)) return bad('time');
    items.push({
      name: typed.name.trim(), sessions_total: n, start_date: start,
      ...(typed.time_text?.trim() && !typed.room ? { time_text: typed.time_text.trim() } : {}), ...(typed.place?.trim() && !typed.room ? { place: typed.place.trim() } : {}), ...(typed.notes?.trim() ? { notes: typed.notes.trim() } : {}),
      ...(!reception && typed.remember ? { remember: true } : {}),
    });
    wishes.push(wishOf(typed));
  }
  if (items.length === 0) return { items, wishes, error: 'none' };
  if (items.length > MAX_BULK) return { items: [], wishes: [], error: 'tooMany' };
  return { items, wishes, error: null };
}
