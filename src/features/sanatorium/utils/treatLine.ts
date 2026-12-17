// The line of treatments (massage, physiotherapy...) works like the line at a doctor's door. A «course» has no dated
// sessions (an hour in words or the live queue, every day anew), a «session» has its own date and time.
import dayjs from 'dayjs';
import type { Appointment } from '../types';
import type { DoctorDay, DoctorDayCourse, DoctorDaySession, LateTreat } from '../types2';
import { hasTime } from './apptWhen';
import { CALL_LEAD_MIN } from './queueCall';

const iso = (d: Date) => dayjs(d).format('YYYY-MM-DDTHH:mm:ss');
const cut = (s: string) => s.slice(0, 19);
/** Minutes after the call or the agreed time when a guest who was not seen counts as «did not come». */
export const GRACE_MIN = 10;

/** What the rules below look at; `at` = the agreed time of the day, null = in the live queue. */
export type Turn = { at: string | null; called_at?: string | null; late_from?: string | null };

/**
 * Something says that the guest did not come: sent to the end of the queue once already, or ten minutes have passed
 * since the call or the agreed time. Somebody who just waits in the queue is not absent.
 */
export function looksAbsent(x: Turn, now: Date = new Date()): boolean {
  if (x.late_from && !x.called_at && !x.at) return true;
  const since = x.called_at && (!x.at || x.called_at > x.at) ? x.called_at : x.at;
  return !!since && dayjs(now).diff(dayjs(since), 'minute', true) >= GRACE_MIN;
}
export const visitTurn = (a: Appointment): Turn => ({ at: hasTime(a) ? a.scheduled_at : null, called_at: a.called_at, late_from: a.late_from });

export type Treat = Turn & {
  kind: LateTreat['kind'];
  id: number;
  guest: string;
  /** What the guest goes to. */
  name: string;
  expected_at?: string | null;
  /** Still to be served today, and the guest is in the house. */
  open: boolean;
  missed: boolean;
  /** The server has the line of treatments (its rows carry `late_from`). */
  known: boolean;
};

const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d)$/;
/** The hour of a course today; words («ertalab»), and a guest sent to the end of the line, stand in the queue. */
function courseTime(p: DoctorDayCourse, day: string): string | null {
  const m = CLOCK.exec((p.time_text ?? '').trim());
  return m && !p.queued ? `${day}T${m[1]!.padStart(2, '0')}:${m[2]}:00` : null;
}
export const courseTurn = (p: DoctorDayCourse, day: string): Treat => ({
  kind: 'course', id: p.id, guest: p.guest?.full_name ?? `#${p.guest_id}`, name: p.name, at: courseTime(p, day),
  called_at: p.called_at, late_from: p.late_from, expected_at: p.expected_at,
  open: !p.done_today && !p.missed_today && p.in_house !== false, missed: !!p.missed_today, known: p.late_from !== undefined,
});
export const sessionTurn = (s: DoctorDaySession): Treat => ({
  kind: 'session', id: s.id, guest: s.guest?.full_name ?? `#${s.guest_id}`, name: s.doctor?.specialty ?? s.procedure_name, at: s.starts_at,
  called_at: s.called_at, late_from: s.late_from, expected_at: s.expected_at,
  open: s.status === 'planned' && s.in_house !== false, missed: s.status === 'missed', known: s.late_from !== undefined,
});
export const treatsOf = (d: DoctorDay | null | undefined): Treat[] => (d ? [...d.sessions.map(sessionTurn), ...d.courses.map((p) => courseTurn(p, d.date))] : []);

/** Whom to call now: a time that has come, then the queue in its order, then whoever is agreed for later today. */
export function nextTreat(list: Treat[], now: Date = new Date()): Treat | null {
  const rest = list.filter((x) => x.known && x.open && !x.called_at);
  const timed = rest.filter((x) => x.at).sort((a, b) => a.at!.localeCompare(b.at!));
  const limit = iso(dayjs(now).add(CALL_LEAD_MIN, 'minute').toDate());
  return timed.find((x) => cut(x.at!) <= limit) ?? rest.find((x) => !x.at) ?? timed[0] ?? null;
}
/** «Kelmadi, keyinga surish»: the guest was called, or the agreed time has passed. */
export const canMoveOn = (x: Treat, now: Date = new Date()): boolean => x.known && x.open && (!!x.called_at || (!!x.at && cut(x.at) <= iso(now)));
/** Today's treatments that may be closed as «did not come»: nobody whose hour is still ahead. */
export const treatsNotCome = (list: Treat[], now: Date = new Date()): Treat[] => list.filter((x) => x.known && x.open && (!x.at || cut(x.at) <= iso(now)));
