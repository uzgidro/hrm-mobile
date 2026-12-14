// Small helpers of the «write to a specialist» flow.
import dayjs from 'dayjs';

/** `YYYY-MM-DD` -> `15.12`; the weekday name comes from the caller (i18n). */
export const dayMonth = (iso: string) => dayjs(iso).format('DD.MM');

export const clampDuration = (text: string): number => Math.min(240, Math.max(5, Number(text.replace(/\D/g, '')) || 20));

/** Default range: from = the later of today and arrival, to = the last night (planned_to - 1 day), never before `from`. */
export function defaultRange(plannedFrom: string, plannedTo: string, today: string): { from: string; to: string } {
  const from = plannedFrom > today ? plannedFrom : today;
  const lastNight = dayjs(plannedTo).subtract(1, 'day').format('YYYY-MM-DD');
  return { from, to: lastNight < from ? from : lastNight };
}

/** Where a session happens: the cabinet, or the doctor (with specialty) when it has no cabinet. */
export function sessionPlace(s: { room?: { label?: string | null; name?: string | null } | null; doctor?: { full_name: string | null; specialty?: string | null } | null }): string | null {
  const room = s.room?.label ?? s.room?.name;
  if (room) return room;
  if (s.doctor?.full_name) return [s.doctor.full_name, s.doctor.specialty].filter(Boolean).join(' · ');
  return null;
}
