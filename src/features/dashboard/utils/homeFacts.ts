// What the role blocks say, computed from the answers of the server. Pure — tested.
import dayjs from 'dayjs';
import type { Href } from 'expo-router';
import type { IconName } from '@/components/Icon';
import type { MenuBadges } from '@/lib/menuBadges';
import type { ModuleTintKey } from '@/theme/tokens';
import type { ChairmanTask, User } from '@/types';
import { canAccessPage, type PageKey } from '@/utils/roles';
import { dayTimeline } from './dayTimeline';
import type { ChronoRow, ZoomRow } from '../faces/faceQueries';

const count = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0);
export const percent = (part: number, whole: number): number =>
  whole > 0 ? Math.min(100, Math.max(0, Math.round((part / whole) * 100))) : 0;

/* ── Attendance of the branch ─────────────────────────────────────────── */

export interface TileStats {
  total_employees_count?: number;
  counted_employees_count?: number;
  kelgan_tile_count?: number;
  late_employees_count?: number;
  absent_employees_count?: number;
}

/** `total` — people expected today: whoever has a day off is not «missing». */
export function presenceOf(s: TileStats | null | undefined) {
  const total = count(s?.counted_employees_count) || count(s?.total_employees_count);
  const arrived = count(s?.kelgan_tile_count);
  return { total, arrived, late: count(s?.late_employees_count), absent: count(s?.absent_employees_count), pct: percent(arrived, total) };
}

/** Share of closed tasks that were closed on time (web v2 IjroPage); `null` — none closed. */
export function ijroRate(s: { done?: number; late_done?: number } | null | undefined): number | null {
  const closed = count(s?.done) + count(s?.late_done);
  return closed ? percent(count(s?.done), closed) : null;
}

/* ── What waits for me ────────────────────────────────────────────────── */

export interface DeskRow {
  key: string;
  page: PageKey;
  icon: IconName;
  tint: ModuleTintKey;
  count: number;
  href: Href;
}
/** Numbers the server adds to the menu badges for the modules that have them. */
type AllBadges = Partial<MenuBadges> & { zoom?: number; services?: number; kpi?: number };

const DESK: { key: keyof AllBadges; page: PageKey; icon: IconName; tint: ModuleTintKey; href: string }[] = [
  { key: 'orders', page: 'orders', icon: 'orders', tint: 'orange', href: '/documents?seg=orders' },
  { key: 'letters', page: 'letters', icon: 'mail', tint: 'green', href: '/documents?seg=letters' },
  { key: 'leaves', page: 'requests', icon: 'checklist', tint: 'pink', href: '/work-leaves' },
  { key: 'services', page: 'services', icon: 'board', tint: 'cyan', href: '/interaktiv-xizmatlar' },
  { key: 'kpi', page: 'kpi', icon: 'target', tint: 'drop', href: '/kpi' },
  { key: 'support', page: 'support', icon: 'help', tint: 'pink', href: '/texnik-yordam' },
  { key: 'projects', page: 'projects', icon: 'board', tint: 'violet', href: '/loyihalar' },
  { key: 'zoom', page: 'zoom', icon: 'globe', tint: 'drop', href: '/zoom' },
  { key: 'fleet', page: 'vehicles', icon: 'mapPin', tint: 'amber', href: '/avtopark' },
];

/**
 * One row per module where something waits for this person. `shown` — blocks on the same
 * screen that already say it (a request list next to a row «requests: 3» is said twice).
 */
export function deskRows(
  user: User | null | undefined,
  badges: AllBadges | null | undefined,
  farCheckins: number | undefined,
  shown: readonly string[] = [],
): DeskRow[] {
  const rows = DESK.filter(
    (d) =>
      canAccessPage(user, d.page) &&
      !(d.key === 'leaves' && shown.includes('leaves')) &&
      !(d.key === 'orders' && shown.includes('signing')),
  ).map(({ key, href, ...d }): DeskRow => ({ key, href: href as Href, count: count(badges?.[key]), ...d }));
  if (canAccessPage(user, 'mobileCheckins')) {
    rows.push({ key: 'farCheckins', page: 'mobileCheckins', icon: 'mapPin', tint: 'green', count: count(farCheckins), href: '/mobil-belgilar' as Href });
  }
  return rows.filter((r) => r.count > 0);
}

/* ── The chairman's day ───────────────────────────────────────────────── */

const minutesOf = (hhmm?: string | null): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

export interface Agenda {
  /** The meeting going on now, else the next one. */
  next: ChairmanTask | null;
  now: boolean;
  /** Minutes until it starts. */
  startsIn: number | null;
  /** After `next`. */
  rest: ChairmanTask[];
  done: number;
}

/** A meeting with no time is «some time today»: it stays ahead until the day is over. */
export function agendaOf(tasks: readonly ChairmanTask[], at: Date = new Date()): Agenda {
  const clock = at.getHours() * 60 + at.getMinutes();
  const over = (k: ChairmanTask) => {
    const start = minutesOf(k.start_time);
    const end = minutesOf(k.end_time) ?? start;
    return end != null && end <= clock && !(minutesOf(k.end_time) == null && end === clock);
  };
  const order = (k: ChairmanTask) => minutesOf(k.start_time) ?? 24 * 60;
  const ahead = tasks.filter((k) => !over(k)).sort((a, b) => order(a) - order(b));
  const next = ahead[0] ?? null;
  const start = minutesOf(next?.start_time);
  return {
    next,
    now: start != null && start <= clock,
    startsIn: start != null && start > clock ? start - clock : null,
    rest: ahead.slice(1),
    done: tasks.length - ahead.length,
  };
}

/* ── My work today ────────────────────────────────────────────────────── */

export type TodayItem =
  | { kind: 'meeting'; key: string; title: string; time: string | null; live: boolean; href: Href }
  | { kind: 'agenda'; key: string; title: string; time: string | null; href: Href }
  | { kind: 'task'; key: string; title: string; late: number; left: number | null; href: Href };

export const TODAY_SHOWN = 5;
const clip = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();

/** Today's meetings by the clock, then my open tasks, the most overdue first. */
export function todayItems(
  zoom: readonly ZoomRow[] = [],
  chrono: readonly ChronoRow[] = [],
  agenda: readonly ChairmanTask[] = [],
  at: Date = new Date(),
): TodayItem[] {
  const meetings: Exclude<TodayItem, { kind: 'task' }>[] = [
    ...zoom
      // A request nobody has approved yet is not a meeting.
      .filter((m) => m.status !== 'pending' && (m.is_live || (m.start_at && dayjs(m.start_at).isSame(at, 'day'))))
      .map((m) => ({
        kind: 'meeting' as const,
        key: `z${m.id}`,
        title: clip(m.topic || m.agenda) || `#${m.id}`,
        time: m.start_at ? dayjs(m.start_at).format('HH:mm') : null,
        live: !!m.is_live,
        href: '/zoom' as Href,
      })),
    ...agenda.map((k) => ({
      kind: 'agenda' as const,
      key: `a${k.id}`,
      title: clip(k.title || k.description) || `#${k.id}`,
      time: k.start_time ? k.start_time.slice(0, 5) : null,
      href: '/chairman-tasks' as Href,
    })),
  ];
  meetings.sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'));
  const urgency = (r: ChronoRow) => (count(r.delay_days) ? -count(r.delay_days) : (r.days_left ?? 999));
  const tasks = [...chrono]
    .sort((a, b) => urgency(a) - urgency(b))
    .map((r) => ({
      kind: 'task' as const,
      key: `t${r.id}`,
      title: clip(r.title) || `#${r.id}`,
      late: count(r.delay_days),
      left: r.days_left ?? null,
      href: { pathname: '/topshiriq', params: { id: String(r.id) } } as Href,
    }));
  return [...meetings, ...tasks].slice(0, TODAY_SHOWN);
}

/* ── My day ───────────────────────────────────────────────────────────── */

/** Length of the working day in minutes; a night shift ends after midnight. `null` — unknown. */
export function shiftMinutes(start?: string | null, end?: string | null): number | null {
  const s = minutesOf(start);
  const e = minutesOf(end);
  if (s == null || e == null || s === e) return null;
  return e > s ? e - s : e + 24 * 60 - s;
}

/** Minutes at work on each day of this week, Monday first, today last. */
export function weekMinutes(events: Parameters<typeof dayTimeline>[0], at: Date = new Date()): number[] {
  const today = dayjs(at);
  const days = ((today.day() + 6) % 7) + 1;
  return Array.from({ length: days }, (_, i) => {
    const day = today.subtract(days - 1 - i, 'day');
    return dayTimeline(events.filter((e) => dayjs(e.happen_time).isSame(day, 'day')), 0, 24, at).workedMinutes;
  });
}
