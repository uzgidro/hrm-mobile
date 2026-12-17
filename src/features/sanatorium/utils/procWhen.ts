// «When» and «who» of a treatment in one place. No time and no planned session = the guest goes by the queue.
import type { TFunction } from 'i18next';
import type { ProcStatus } from '../types';

type Planned = { status?: string | null };
export type ShownProc = {
  name: string;
  time_text?: string | null;
  place?: string | null;
  status?: ProcStatus;
  specialty?: string | null;
  doctor?: { full_name: string | null } | null;
  sessions?: Planned[];
  sessions_today?: Planned[];
};

const fold = (s?: string | null) => (s ?? '').trim().toLocaleLowerCase();
const hasPlan = (p: ShownProc) => [...(p.sessions ?? []), ...(p.sessions_today ?? [])].some((s) => !s.status || s.status === 'planned');

/** The written time, or «Navbat bo'yicha»; null when its sessions have their own times or the treatment is over. */
export function procTime(p: Pick<ShownProc, 'time_text' | 'status' | 'sessions' | 'sessions_today'>, t: TFunction): string | null {
  const own = p.time_text?.trim();
  if (own) return own;
  if (hasPlan(p as ShownProc) || (p.status && p.status !== 'active')) return null;
  return t('sanCare.queue');
}

/** Who carries it out («Massaj · Karimova N.»), without repeating what the name and the place already say. */
export function procWho(p: ShownProc): string | null {
  const specialty = p.specialty && fold(p.specialty) !== fold(p.name) ? p.specialty : null;
  const doctor = p.doctor?.full_name && !fold(p.place).includes(fold(p.doctor.full_name)) ? p.doctor.full_name : null;
  return [specialty, doctor].filter(Boolean).join(' · ') || null;
}

/** «09:00 · 2-xona · Massaj»: the line under a treatment's name everywhere. */
export const procLine = (p: ShownProc, t: TFunction): string => [procTime(p, t), p.place, procWho(p)].filter(Boolean).join(' · ');
