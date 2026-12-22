// Pure helpers of the management dashboard.
import dayjs from 'dayjs';
import type { User } from '@/types';
import type { AttentionKind, MgmtAttention, MgmtChange, MgmtNumbers } from '../api/management';
import { hasSanRole } from './sanatorium';
import { fmtChange, trendOf, type Trend } from './weekly';

/** The dashboard exists only when the server sends the flag; an older server never does. */
export const canSeeManagement = (user: User | null | undefined): boolean => user?.sanatorium_management === true;

/** The view-only management starts its sanatorium home on the dashboard. */
export const managementIsHome = (user: User | null | undefined): boolean => canSeeManagement(user) && user?.sanatorium_read_only === true;

/**
 * Attention kinds this account may narrow the booking list to (web SanBookingsPage): who owes money
 * is the registrar's business, which the view-only account holds too.
 */
export const bookingIssues = (user: User | null | undefined): string[] => {
  if (hasSanRole(user, 'registrar')) return ISSUE_KINDS;
  return hasSanRole(user, 'room_keeper') ? ISSUE_KINDS.filter((k) => k !== 'left_in_debt') : [];
};

/** The existing screen that lists the records of an attention item; null where there is none. */
export function attentionRoute(kind: string): string | null {
  switch (kind) {
    case 'overstay':
    case 'left_in_debt':
    case 'late_arrival':
    case 'no_doctor': return `/sanatorium-bookings?issue=${kind}`;
    case 'old_requests': return '/sanatorium-requests';
    case 'rooms_out': return '/sanatorium-rooms';
    case 'conclusions': return '/sanatorium-conclusions';
    default: return null;
  }
}

/** Attention kinds the booking list can be narrowed to. */
export const ISSUE_KINDS = ['overstay', 'left_in_debt', 'late_arrival', 'no_doctor'];

export const ATTENTION_KINDS: AttentionKind[] = ['overstay', 'left_in_debt', 'late_arrival', 'old_requests', 'no_doctor', 'rooms_out', 'conclusions'];

/** Known kinds first in the server order; a kind this version does not know is dropped (no label to show). */
export const knownAttention = (rows: MgmtAttention[]): MgmtAttention[] => rows.filter((r) => r.count > 0 && (ATTENTION_KINDS as string[]).includes(r.kind));

/** Arrow + signed value; growth of every compared figure is good, so up is good. */
const ARROW: Record<Trend, string> = { up: '▲ ', down: '▼ ', flat: '= ', none: '' };
/** Compared by the value they had: «+5,3 points» had to be explained. */
export const POINT_KEYS: (keyof MgmtNumbers)[] = ['occupancy_percent', 'rating', 'average_stay'];
/** `was`: the sentence with the former value, for POINT_KEYS. */
export function changeText(change: MgmtChange, key: keyof MgmtNumbers, was: string): string {
  const v = change[key];
  const txt = POINT_KEYS.includes(key) ? (v == null ? '' : was) : fmtChange(v, '%', '');
  return txt ? `${ARROW[trendOf(v)]}${txt}` : '';
}
/** Nothing was recorded in the period before: no comparison at all. */
export const nothingToCompare = (change: MgmtChange): boolean => Object.values(change).every((v) => v == null);
/** Length of a period in days, both ends included. */
export const daysOf = (p: { from: string; to: string }): number => dayjs(p.to).diff(dayjs(p.from), 'day') + 1;
export const changeTrend = (change: MgmtChange, key: keyof MgmtNumbers): Trend => trendOf(change[key]);

const num = (v: string | number | null | undefined) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** Money series for a column chart in millions (so the axis labels stay short). */
export const toMillions = (rows: { amount?: string; collected?: string }[]): number[] =>
  rows.map((r) => Math.round((num(r.amount ?? r.collected) / 1_000_000) * 10) / 10);

/** `2026-03` -> `03.26`. */
export const monthLabel = (m: string): string => dayjs(`${m}-01`).format('MM.YY');

export const sumMoney = (rows: { amount: string }[]): number => rows.reduce((s, r) => s + num(r.amount), 0);

/** Keys of a count map ordered by size, zero counts dropped; used for the type / sex splits. */
export function splitRows(map: Record<string, number> | undefined, order: string[]): { key: string; count: number }[] {
  const m = map ?? {};
  const keys = [...order.filter((k) => k in m), ...Object.keys(m).filter((k) => !order.includes(k))];
  return keys.map((key) => ({ key, count: m[key] ?? 0 })).filter((r) => r.count > 0);
}

export const percentOf = (part: number, total: number): number => (total > 0 ? Math.round((part / total) * 100) : 0);
