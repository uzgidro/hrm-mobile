// Room price with / without treatment (round 2026-12-14): the shared rules of the booking forms
// and lists, the same as the web app's `treatmentPrice.ts`.
import type { GuestType } from '../types';
import { fmtMoney } from './sanatorium';

/** Treatment and contract guests are billed by the price with treatment; rest and hotel guests by the one without. */
export const defaultWithTreatment = (t?: GuestType | null): boolean => t === 'treatment' || t === 'contract';

/** The flag a form shows: what the registrar chose, otherwise the default of the guest type. */
export const treatmentOf = (chosen: boolean | undefined, guestType?: GuestType | null): boolean => chosen ?? defaultWithTreatment(guestType);

/** The registrar's own choice of a saved stay, or undefined when it is just the type's default (it then follows a type change). */
export const chosenTreatment = (saved: boolean | undefined, guestType: GuestType): boolean | undefined =>
  saved === undefined || saved === defaultWithTreatment(guestType) ? undefined : saved;

type Priced = { price_per_day?: string | null; price_per_day_treatment?: string | null };

/** Has its own price with treatment that differs from the one without. */
export const hasTreatmentPrice = (r: Priced): boolean =>
  r.price_per_day_treatment != null && r.price_per_day_treatment !== '' && Number(r.price_per_day_treatment) !== Number(r.price_per_day ?? 0);

/** «muolajasiz 100 000 · muolaja bilan 150 000» (the caller adds the currency), or just «100 000» when both are the same. */
export function roomPrices(t: (k: string) => string, r: Priced): string {
  if (!hasTreatmentPrice(r)) return fmtMoney(r.price_per_day);
  return `${t('sanatorium.price.withoutShort')} ${fmtMoney(r.price_per_day)} · ${t('sanatorium.price.withShort')} ${fmtMoney(r.price_per_day_treatment)}`;
}

/** «Muolaja bilan» / «Muolajasiz», or «Shartnoma narxi (org)» when the organization's contract price is used. */
export function stayPriceKind(
  t: (k: string, o?: Record<string, unknown>) => string,
  s: { with_treatment?: boolean; contract_price?: { organization_name: string | null } | null },
): string | null {
  if (s.contract_price) return t('sanatorium.price.contractPrice', { org: s.contract_price.organization_name ?? '—' });
  if (s.with_treatment === undefined) return null;
  return t(s.with_treatment ? 'sanatorium.price.withTreatment' : 'sanatorium.price.withoutTreatment');
}
