// Pure helpers of the doctor's one-screen desk: who is in which list, who counts as «first exam».
import type { User } from '@/types';
import type { MyGuest } from '../simple/types';
import type { Appointment } from '../types';
import { sortVisits } from './apptWhen';
import { sanRoles } from './sanatorium';

/** A person whose only sanatorium role is «doctor»: the doctor's desk is their home screen. */
export const isDoctorOnly = (user: User | null | undefined): boolean => {
  const roles = sanRoles(user);
  return roles.length > 0 && roles.every((r) => r === 'doctor');
};

/** In-house guest of this doctor who still needs the first exam and has no visit at all. */
export const needsFirstExam = (g: MyGuest): boolean => !!g.can_start_exam && !g.has_exam && !g.next_appointment;

const fold = (s: string) => s.toLocaleLowerCase();
/** Name / phone / room match of a search text (empty text matches everybody). */
export function matchesGuest(g: { full_name?: string | null; phone?: string | null } | null | undefined, room: string | null | undefined, text: string): boolean {
  const q = fold(text.trim());
  if (!q) return true;
  return fold(`${g?.full_name ?? ''} ${g?.phone ?? ''} ${room ?? ''}`).includes(q);
}

export type DeskLists = { queue: Appointment[]; seen: Appointment[]; mine: MyGuest[]; first: MyGuest[] };
/** Queue = open visits (timed by time, then the queued ones); seen = done visits and those who did not come; first = guests who need the first exam. */
export function splitDesk(appts: Appointment[], mine: MyGuest[] | null | undefined, text: string, showFirst: boolean): DeskLists {
  const ok = (a: Appointment) => matchesGuest(a.guest, a.room_number, text);
  const myList = (mine ?? []).filter((g) => matchesGuest(g.guest, g.room?.number, text));
  return {
    queue: sortVisits(appts.filter((a) => a.status === 'scheduled' && ok(a))),
    seen: appts.filter((a) => (a.status === 'done' || a.status === 'missed') && ok(a)).sort((a, b) => (b.finished_at ?? b.scheduled_at).localeCompare(a.finished_at ?? a.scheduled_at) || b.id - a.id),
    mine: myList,
    first: showFirst ? myList.filter(needsFirstExam) : [],
  };
}
