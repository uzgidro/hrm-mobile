// Pure helpers of the live-queue call: who is next, the «called» chip, the nurse's «ahead» line, the toast after a call.
import dayjs from 'dayjs';
import type { Appointment } from '../types';
import type { CallResult } from '../types2';
import { hasTime } from './apptWhen';
import { fmtTime } from './sanatorium';

export const isCalled = (a: Pick<Appointment, 'called_at'>): boolean => !!a.called_at;
const open = (a: Appointment) => a.status === 'scheduled';
/** `in_house === false`: not settled yet, cannot be called. A missing field (older server) counts as in house. */
export const inHouse = (a: Pick<Appointment, 'in_house'>): boolean => a.in_house !== false;

/** Minutes before the booked time a timed visit counts as «its time has come». */
export const CALL_LEAD_MIN = 5;
/**
 * The visit «Keyingisini chaqirish» rings (same rule as the web): a timed visit whose time has come (<= now + 5 min)
 * first, then the first uncalled queued guest who has a place in line. Somebody booked for later is never picked.
 */
export function nextToCall(list: Appointment[], now: Date = new Date()): Appointment | null {
  const rest = list.filter((a) => open(a) && !isCalled(a) && inHouse(a));
  const limit = dayjs(now).add(CALL_LEAD_MIN, 'minute').format('YYYY-MM-DDTHH:mm:ss');
  return rest.find((a) => hasTime(a) && a.scheduled_at.slice(0, 19) <= limit) ?? rest.find((a) => !hasTime(a) && (a.queue_ahead ?? null) !== null) ?? null;
}

/** «Qayta chaqirish» once the guest was called, «Chaqirish» before. */
export const callLabelKey = (a: Appointment): 'sanDay.call.again' | 'sanDay.call.one' => (isCalled(a) ? 'sanDay.call.again' : 'sanDay.call.one');

/** A queued, called, still open visit may be sent to the end of the line. */
export const canPostpone = (a: Appointment): boolean => open(a) && !hasTime(a) && isCalled(a);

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
