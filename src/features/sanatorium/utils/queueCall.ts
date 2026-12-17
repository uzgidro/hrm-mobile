// Pure helpers of the live-queue call: who is next, the «called» chip, the nurse's «ahead» line, the toast after a call.
import dayjs from 'dayjs';
import type { TFunction } from 'i18next';
import type { Appointment } from '../types';
import type { CallResult, LateGuest } from '../types2';
import { hasTime } from './apptWhen';
import { fmtTime } from './sanatorium';

export const isCalled = (a: Pick<Appointment, 'called_at'>): boolean => !!a.called_at;
const open = (a: Appointment) => a.status === 'scheduled';
/** `in_house === false`: not settled yet, cannot be called. A missing field (older server) counts as in house. */
export const inHouse = (a: Pick<Appointment, 'in_house'>): boolean => a.in_house !== false;

/** Minutes before the booked time a timed visit counts as «its time has come». */
export const CALL_LEAD_MIN = 5;
const iso = (d: Date) => dayjs(d).format('YYYY-MM-DDTHH:mm:ss');
const sameDay = (a: Appointment, now: Date) => a.scheduled_at.slice(0, 10) === iso(now).slice(0, 10);
/** The server moves guests who are late, also those with a time, and knows who did not come (its rows carry `late_from`). */
export const knowsLate = (a: Pick<Appointment, 'late_from'>): boolean => a.late_from !== undefined;

/**
 * The visit «Keyingisini chaqirish» rings (the rule of the server and the web): a timed visit whose time has come
 * (<= now + 5 min), then the first uncalled queued guest who has a place in line, then whoever is booked for later
 * today: a doctor who is ahead of the time need not wait. Somebody who is inside already is never «next».
 */
export function nextToCall(list: Appointment[], now: Date = new Date()): Appointment | null {
  const rest = list.filter((a) => open(a) && !isCalled(a) && inHouse(a) && !a.started_at);
  const limit = iso(dayjs(now).add(CALL_LEAD_MIN, 'minute').toDate());
  return rest.find((a) => hasTime(a) && a.scheduled_at.slice(0, 19) <= limit)
    ?? rest.find((a) => !hasTime(a) && (a.queue_ahead ?? null) !== null)
    // An older server cannot take an early call back when nobody comes: there it is not offered.
    ?? rest.find((a) => hasTime(a) && knowsLate(a) && sameDay(a, now))
    ?? null;
}
/** The agreed time of a guest who is called before it, else null. */
export const calledAhead = (a: Appointment, now: Date = new Date()): string | null =>
  (hasTime(a) && a.scheduled_at.slice(0, 19) > iso(dayjs(now).add(CALL_LEAD_MIN, 'minute').toDate()) ? fmtTime(a.scheduled_at) : null);

/** «Qayta chaqirish» once the guest was called, «Chaqirish» before. */
export const callLabelKey = (a: Appointment): 'sanDay.call.again' | 'sanDay.call.one' => (isCalled(a) ? 'sanDay.call.again' : 'sanDay.call.one');

/**
 * «Kelmadi, keyinga surish»: the guest was called, or the agreed time has passed. An older server moves only the
 * queued ones, so there a visit with a time keeps no such button.
 */
export function canPostpone(a: Appointment, now: Date = new Date()): boolean {
  if (!open(a)) return false;
  if (!hasTime(a)) return isCalled(a);
  return knowsLate(a) && inHouse(a) && sameDay(a, now) && (isCalled(a) || a.scheduled_at.slice(0, 19) <= iso(now));
}

/** Where a guest who did not come is now; `was` = the visit before: called ahead of the agreed time, it keeps the time. */
export function movedText(m: Pick<LateGuest, 'name' | 'has_time' | 'scheduled_at'>, t: TFunction, was?: Pick<Appointment, 'scheduled_at' | 'has_time'>): string {
  if (!m.has_time) return t('sanTurn.visit.movedEnd', { name: m.name });
  const time = fmtTime(m.scheduled_at);
  return was && hasTime(was) && was.scheduled_at.slice(0, 16) === m.scheduled_at.slice(0, 16) ? t('sanTurn.visit.kept', { name: m.name, time }) : t('sanTurn.visit.moved', { name: m.name, time });
}

/**
 * Today's visits to be marked «did not come»: open, in house, past their time (or in the line) and not begun.
 * Empty while anybody else is still expected or is inside: the day is not over then. `begun` = the text of the visit
 * waits on this device (written without a connection), so the guest was there.
 */
export function notCome(list: Appointment[], begun: (id: number) => boolean = () => false, now: Date = new Date()): Appointment[] {
  const left = list.filter((a) => open(a) && inHouse(a));
  const late = left.filter((a) => knowsLate(a) && !a.started_at && !begun(a.id) && a.scheduled_at.slice(0, 19) <= iso(now));
  return late.length === left.length ? late : [];
}

/** Calling is offered on open visits: queued ones, and timed ones of today (the server allows both). */
export const canCallRow = (a: Appointment, today: string = dayjs().format('YYYY-MM-DD')): boolean => open(a) && inHouse(a) && (!hasTime(a) || a.scheduled_at.slice(0, 10) === today);

/** `HH:mm` of the call, null when the server did not send `called_at`. */
export const calledTime = (a: Pick<Appointment, 'called_at'>): string | null => (a.called_at ? fmtTime(a.called_at) : null);

export type CallToast = 'reached' | 'nurse' | 'nobody';
/** What to tell the doctor after a call: the guest got the message / only the nurse was told / nobody. */
export function callToast(r: Pick<CallResult, 'guest_reached' | 'nurse_told'> | null | undefined): CallToast {
  if (r?.guest_reached) return 'reached';
  if (r?.nurse_told) return 'nurse';
  return 'nobody';
}

export type AheadLine = { kind: 'called'; time: string | null } | { kind: 'first' } | { kind: 'ahead'; n: number };
/** The nurse's line of a visit: called / first / «n ahead». Null when the server sent neither field or it has a time. */
export function aheadLine(a: Appointment): AheadLine | null {
  if (a.status !== 'scheduled') return null;
  if (isCalled(a)) return { kind: 'called', time: calledTime(a) };
  if (typeof a.queue_ahead !== 'number') return null;
  return a.queue_ahead <= 0 ? { kind: 'first' } : { kind: 'ahead', n: a.queue_ahead };
}
