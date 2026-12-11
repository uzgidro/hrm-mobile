// Pure helpers of the weekly summary tiles.
import { addDays } from './sanatorium';

export type Trend = 'up' | 'down' | 'flat' | 'none';
/** null = nothing to compare with. */
export const trendOf = (v: number | null | undefined): Trend => (v == null || Number.isNaN(v) ? 'none' : v > 0 ? 'up' : v < 0 ? 'down' : 'flat');

/** `+12,5%` / `−3 b.p.` (the minus is a real minus sign); empty when there is nothing to compare. */
export function fmtChange(v: number | null | undefined, unit: '%' | 'pt', pointsLabel = 'pt'): string {
  if (v == null || Number.isNaN(v)) return '';
  const n = String(Math.abs(Math.round(v * 10) / 10)).replace('.', ',');
  const sign = v > 0 ? '+' : v < 0 ? '−' : '';
  return `${sign}${n}${unit === '%' ? '%' : ` ${pointsLabel}`}`;
}

/** Money as «12,3 mln» / «850 000» (the unit word comes from the caller). */
export function fmtMoney(v: string | number | null | undefined, mln = 'mln'): string {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace('.', ',')} ${mln}`;
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Previous / next week as the `day` of the request; next is blocked past the last finished week. */
export const shiftWeek = (from: string, dir: -1 | 1): string => addDays(from, 7 * dir);
