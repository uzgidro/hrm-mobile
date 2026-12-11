// Pure helpers of the live-queue call: who is next, the «called» chip, the nurse's «ahead» line, the toast after a call.
import type { Appointment } from '../types';
import type { CallResult } from '../types2';
import { hasTime } from './apptWhen';
import { fmtTime } from './sanatorium';

export const isCalled = (a: Pick<Appointment, 'called_at'>): boolean => !!a.called_at;
const open = (a: Appointment) => a.status === 'scheduled';

/**
 * The visit «Keyingisini chaqirish» rings: the first open one in the list that was not called yet. Queued visits
 * come first (a timed visit may not have arrived); only when none is left the first timed one is offered.
 */
export function nextToCall(list: Appointment[]): Appointment | null {
  const rest = list.filter((a) => open(a) && !isCalled(a));
  return rest.find((a) => !hasTime(a)) ?? rest[0] ?? null;
}

/** «Qayta chaqirish» once the guest was called, «Chaqirish» before. */
export const callLabelKey = (a: Appointment): 'sanDay.call.again' | 'sanDay.call.one' => (isCalled(a) ? 'sanDay.call.again' : 'sanDay.call.one');

/** A queued, called, still open visit may be sent to the end of the line. */
export const canPostpone = (a: Appointment): boolean => open(a) && !hasTime(a) && isCalled(a);

/** Calling is offered on open visits only; the per-row control is for queued visits (the top button also takes a timed one). */
export const canCallRow = (a: Appointment): boolean => open(a) && !hasTime(a);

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
