// «Qarzni 0 qilib chiqarish»: the registrar confirms that a leaving guest has paid everything, and the server writes
// the rest down as paid (`settle_debt`). An older server refuses the field, and it is never dropped in silence (that
// would leave the debt): the same money is recorded there as ordinary payments, for exactly what the server says is owed.
import { apiClient } from '@/api/client';
import { SANATORIUM_STAY_EARLY_LEAVE, SANATORIUM_STAYS_GROUP_CHECK_OUT } from '@/api/urls';
import type { Stay } from '../types';
import { sanErrorInfo } from '../utils/sanatorium';
import type { ChoiceBody } from '../utils/stayChoice';
import { payExactly } from './api';
import { debtNumber, isMissingEndpoint, newClientRef, warningsOf } from './utils';

/** 422 «I do not know settle_debt» of an older server. */
export function refusesSettle(e: unknown): boolean {
  const r = (e as { response?: { status?: number; data?: { detail?: unknown } } } | undefined)?.response;
  return r?.status === 422 && Array.isArray(r.data?.detail)
    && (r.data.detail as { type?: unknown; loc?: unknown[] }[]).some((i) => i?.type === 'extra_forbidden' && Array.isArray(i.loc) && i.loc[i.loc.length - 1] === 'settle_debt');
}

type Owed = { stay_id: number; name?: string; amount: string };
/**
 * The debt could not be cleared on this server: the caller offers the ordinary ways instead. It looks like the server's
 * own `debt_exists`, so what is still owed is shown by the same code; without `rest` the sum is not known here.
 */
export class SettleFailed extends Error {
  response?: unknown;
  constructor(rest?: Owed[]) {
    super('settle_failed');
    if (rest) this.response = { status: 409, data: { detail: { code: 'debt_exists', params: { amount: String(rest.reduce((n, x) => n + debtNumber(x.amount), 0)), stays: rest } } } };
  }
}

/** One reference per sum of a stay, kept by the sheet: a retry after a lost answer never adds the money twice. */
export type PayRefs = Map<string, string>;
const refOf = (refs: PayRefs, x: Owed) => {
  const key = `${x.stay_id}:${x.amount}`;
  if (!refs.has(key)) refs.set(key, newClientRef());
  return refs.get(key)!;
};
const offline = (e: unknown) => !(e as { response?: unknown } | undefined)?.response;
/** Pays every stay; what could not be paid comes back (a lost connection is thrown: the same press may be repeated). */
async function payAll(owed: Owed[], refs: PayRefs): Promise<Owed[]> {
  for (const [i, x] of owed.entries()) {
    try {
      await payExactly(x.stay_id, x.amount, refOf(refs, x));
    } catch (e) {
      if (offline(e)) throw e;
      return owed.slice(i);
    }
  }
  return [];
}
const owedOf = (list: unknown): Owed[] | null => {
  const rows = (Array.isArray(list) ? list : []) as Owed[];
  return rows.length > 0 && rows.every((x) => typeof x?.stay_id === 'number' && debtNumber(x.amount) > 0) ? rows : null;
};

type OutResult = { stays?: Stay[]; warnings?: unknown[] };
export async function settleCheckOut({ ids, choice, refs }: { ids: number[]; choice?: ChoiceBody; refs: PayRefs }): Promise<OutResult> {
  const post = (more: Record<string, unknown>) => apiClient.post<OutResult>(SANATORIUM_STAYS_GROUP_CHECK_OUT, { stay_ids: ids, ...more, ...choice }).then((r) => r.data);
  try {
    return await post({ settle_debt: true });
  } catch (e) {
    if (isMissingEndpoint(e)) throw new SettleFailed();
    if (!refusesSettle(e)) throw e;
  }
  try {
    return await post({});
  } catch (e) {
    const { code, params } = sanErrorInfo(e);
    if (code !== 'debt_exists') throw e;
    const owed = owedOf(params.stays);
    if (!owed) throw new SettleFailed();
    const rest = await payAll(owed, refs);
    if (rest.length) throw new SettleFailed(rest);
  }
  return post({});
}

type LeaveResult = Stay & { stays?: Stay[]; warnings?: unknown[] };
/** Early leave with the debt cleared. An older server closes the stay first (only then the sum is final), then takes the money. */
export async function settleEarlyLeave({ id, leave_date, reason, whole_group, refs }: { id: number; leave_date: string; reason: string; whole_group?: boolean; refs: PayRefs }): Promise<LeaveResult> {
  const post = (more: Record<string, unknown>) =>
    apiClient.post<LeaveResult>(SANATORIUM_STAY_EARLY_LEAVE(id), { leave_date, reason, ...(whole_group ? { whole_group: true } : {}), ...more }).then((r) => r.data);
  try {
    return await post({ settle_debt: true });
  } catch (e) {
    if (!refusesSettle(e)) throw e;
  }
  const res = await post({});
  const debts = warningsOf(res).filter((w) => w.code === 'debt');
  const owed = owedOf(debts.map((w) => ({ ...w, stay_id: typeof w.stay_id === 'number' ? w.stay_id : whole_group ? undefined : id })));
  if (!owed) return res;
  // The guest has left already: whatever stays unpaid is only told, never thrown.
  const rest = await payAll(owed, refs).catch(() => owed);
  return { ...res, warnings: [...warningsOf(res).filter((w) => w.code !== 'debt'), ...rest.map((x) => ({ code: 'debt', stay_id: x.stay_id, amount: x.amount }))] };
}
