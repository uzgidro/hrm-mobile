// Pure helpers of the stay discount UI: money breakdown lines, the manual-discount input, and the
// range a checked-in stay's start date may move within. No React, no network.
import dayjs from 'dayjs';
import type { PriceLines } from '../types';

/** "10.00" -> "10", "12.50" -> "12.5" (display only). */
export const pctText = (v: string | number | null | undefined): string => {
  const n = Number(v);
  return Number.isFinite(n) ? String(Math.round(n * 100) / 100) : '0';
};

export type DiscountLine = { key: string; label: string; amount: string };
type Tr = (key: string, opts?: Record<string, unknown>) => string;

/** Breakdown rows (gross, one per discount); empty when the server sent no `price_lines` or no discount applies. */
export function discountLines(pl: PriceLines | null | undefined, t: Tr): DiscountLine[] {
  if (!pl || !Array.isArray(pl.discounts) || pl.discounts.length === 0) return [];
  const rows: DiscountLine[] = [{ key: 'gross', label: t('sanatorium.money.gross'), amount: pl.gross }];
  pl.discounts.forEach((d, i) => {
    const percent = pctText(d.percent);
    const label =
      d.kind === 'child' ? t('sanatorium.money.discountChild', { percent })
      : d.kind === 'employee' ? t('sanatorium.money.discountEmployee', { percent })
      : d.reason ? t('sanatorium.money.discountManual', { percent, reason: d.reason })
      : t('sanatorium.money.discountManualNoReason', { percent });
    rows.push({ key: `${d.kind}-${i}`, label, amount: d.amount });
  });
  return rows;
}

export type DiscountInput = { percent: string | null; reason: string; error: 'percentRange' | 'reasonRequired' | null };

/** Manual discount as typed: percent 0..100 with 2 decimals, reason (<= 255) required when percent > 0. */
export function parseDiscountInput(rawPercent: string, rawReason: string): DiscountInput {
  const txt = rawPercent.trim().replace(',', '.');
  const n = txt === '' ? 0 : Number(txt);
  if (!Number.isFinite(n) || n < 0 || n > 100) return { percent: null, reason: rawReason, error: 'percentRange' };
  const reason = rawReason.trim().slice(0, 255);
  if (n > 0 && reason === '') return { percent: n.toFixed(2), reason, error: 'reasonRequired' };
  // Percent 0 removes the discount and clears the reason.
  return { percent: n.toFixed(2), reason: n > 0 ? reason : '', error: null };
}

/** Dates a checked-in stay's start may move to: (planned_from, check-in day]; null = not movable. */
export function startMoveRange(plannedFrom: string, checkedInAt: string | null | undefined): { min: string; max: string } | null {
  if (!checkedInAt) return null;
  const min = dayjs(plannedFrom).add(1, 'day').format('YYYY-MM-DD');
  const max = dayjs(checkedInAt).format('YYYY-MM-DD');
  return min <= max ? { min, max } : null;
}
