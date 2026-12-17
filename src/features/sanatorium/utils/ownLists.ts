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
/** When and by whom: `timed` false = in the queue; a missing flag follows the text. */
export type Plan = { timed?: boolean; time_text?: string; specialtyId?: number | null; doctorId?: number | null };
export type Ticked = { sessions: string } & Wish & Plan;
export type TypedItem = { name: string; sessions: string; remember: boolean; place?: string; notes?: string } & Wish & Plan;
/** A saved treatment with a time starts with it, one without a time starts in the queue. */
export const planOf = (p: Pick<MyProcedure, 'time_text' | 'specialty_id'> | null): Plan =>
  ({ timed: !!p?.time_text?.trim(), time_text: p?.time_text?.trim() ?? '', specialtyId: p?.specialty_id ?? null, doctorId: null });
export const isTimed = (x: Plan): boolean => x.timed ?? !!x.time_text?.trim();
/** The time to send; null = in the queue. */
export const planTime = (x: Plan): string | null => (isTimed(x) ? x.time_text?.trim() || null : null);
/** «Vaqt belgilash» is chosen and no time is given. */
export const planEmpty = (x: Plan): boolean => isTimed(x) && !planTime(x);
export type People = { specialty: (id: number) => string | undefined; doctor: (id: number) => string | undefined };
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
 * `error` names the first problem; an empty selection is an error too. `who` says in words who carries the item out where
 * its name does not (for a server that knows no specialties).
 */
export function buildBulk(
  presets: MyProcedure[], ticked: Record<number, Ticked>, typed: TypedItem | null, start: string, reception = false, people?: People,
): { items: BulkItem[]; wishes: (ScheduleWish | null)[]; who: (string | null)[]; error: 'none' | 'sessions' | 'name' | 'tooMany' | 'time' | 'when' | null } {
  const items: BulkItem[] = [];
  const wishes: (ScheduleWish | null)[] = [];
  const who: (string | null)[] = [];
  const bad = (error: 'sessions' | 'name' | 'time' | 'when' | 'tooMany' | 'none') => ({ items: [] as BulkItem[], wishes: [] as (ScheduleWish | null)[], who: [] as (string | null)[], error });
  /** The cabinet is planned after: say nothing about the queue yet. Otherwise the time, if there is one. */
  const when = (x: Plan & Wish): Partial<BulkItem> => (x.room ? { time_later: true } : planTime(x) ? { time_text: planTime(x)! } : {});
  const by = (x: Plan): Partial<BulkItem> =>
    reception || !x.specialtyId ? {} : { specialty_id: x.specialtyId, ...(x.doctorId ? { doctor_staff_id: x.doctorId } : {}) };
  const words = (x: Plan, name: string): string | null => {
    if (reception || !x.specialtyId) return null;
    const specialty = people?.specialty(x.specialtyId);
    return [specialty && fold(specialty) !== fold(name) ? specialty : null, x.doctorId ? people?.doctor(x.doctorId) : null].filter(Boolean).join(' · ') || null;
  };
  const timeBad = (w: Wish) => !!w.room && !!(w.time ?? '').trim() && timeOf(w.time) === null;
  for (const p of presets) {
    const t = ticked[p.id];
    if (!t) continue;
    const n = sessionsOf(t.sessions);
    if (n === null) return bad('sessions');
    if (timeBad(t)) return bad('time');
    const plan = t.timed === undefined ? { ...planOf(p), ...t } : t;
    if (!t.room && planEmpty(plan)) return bad('when');
    items.push({
      ...(reception ? {} : { preset_id: p.id }), name: p.name, sessions_total: n, start_date: start,
      // A chosen cabinet decides the place and the time: the guest must not be told two different ones.
      ...when({ ...plan, room: t.room }), ...by(plan), ...(p.place && !t.room ? { place: p.place } : {}), ...(p.notes ? { notes: p.notes } : {}),
    });
    wishes.push(wishOf(t));
    who.push(words(plan, p.name));
  }
  // Without a name the treatment is called like its specialty («Massaj»).
  const name = typed ? typed.name.trim() || (!reception && typed.specialtyId ? people?.specialty(typed.specialtyId) ?? '' : '') : '';
  if (typed && (name || (!reception && typed.specialtyId))) {
    if (name.length < 2) return bad('name');
    const n = sessionsOf(typed.sessions);
    if (n === null) return bad('sessions');
    if (timeBad(typed)) return bad('time');
    if (!typed.room && planEmpty(typed)) return bad('when');
    items.push({
      name, sessions_total: n, start_date: start,
      ...when(typed), ...by(typed), ...(typed.place?.trim() && !typed.room ? { place: typed.place.trim() } : {}), ...(typed.notes?.trim() ? { notes: typed.notes.trim() } : {}),
      ...(!reception && typed.remember ? { remember: true } : {}),
    });
    wishes.push(wishOf(typed));
    who.push(words(typed, name));
  }
  if (items.length === 0) return bad('none');
  if (items.length > MAX_BULK) return bad('tooMany');
  return { items, wishes, who, error: null };
}
