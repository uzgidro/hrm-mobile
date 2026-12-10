// «When» of an appointment in one place. A live-queue visit (has_time === false) never shows a clock time:
// its `scheduled_at` carries only the day. A missing flag (older server) means a timed visit.
import type { TFunction } from 'i18next';
import dayjs from 'dayjs';
import { fmtDate, fmtDateTime, fmtTime } from './sanatorium';

type Timed = { scheduled_at: string; has_time?: boolean };

export const hasTime = (a: { has_time?: boolean } | null | undefined): boolean => a?.has_time !== false;

/** Clock time (`HH:mm`) of a timed visit, «Navbat bo'yicha» of a queued one. */
export function apptTime(a: Timed, t: TFunction): string {
  return hasTime(a) ? fmtTime(a.scheduled_at) : t('sanCare.queue');
}

/** Date + clock time of a timed visit, «DD.MM.YYYY, Navbat bo'yicha» of a queued one. */
export function apptDateTime(a: Timed, t: TFunction): string {
  return hasTime(a) ? fmtDateTime(a.scheduled_at) : t('sanCare.queueDay', { day: fmtDate(a.scheduled_at) });
}

/** Sort key: timed visits by time first, then queued ones in the order the server sent them. */
export function sortVisits<T extends Timed & { id: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ta = hasTime(a);
    const tb = hasTime(b);
    if (ta !== tb) return ta ? -1 : 1;
    if (ta) return a.scheduled_at.localeCompare(b.scheduled_at) || a.id - b.id;
    return dayjs(a.scheduled_at).valueOf() - dayjs(b.scheduled_at).valueOf() || a.id - b.id;
  });
}

/** Marker value of «Navbat bo'yicha» where a time string is expected (wizard draft, slot pickers). */
export const QUEUE = 'queue';
export const isQueue = (v?: string | null): boolean => v === QUEUE;
