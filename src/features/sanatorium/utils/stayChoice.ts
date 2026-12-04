// Pure logic of the "late arrival" / "overstay" confirmation: the server answers 409 `late_arrival` (check-in)
// or `overstay` (check-out) until the registrar says how to bill; the call is then repeated with the choice.
// No React, no network (the dialog lives in components/StayChoiceSheet.tsx).
import { sanErrorInfo } from './sanatorium';

export type ChoiceKind = 'late' | 'overstay';
/** Body keys of the retried request: check-in `start`, check-out `extend`. */
export type ChoiceBody = { start?: 'today' | 'booked'; extend?: boolean };
export type ChoiceAsk = {
  kind: ChoiceKind;
  /** Booked start (late) / planned departure (overstay), ISO; null when the server did not say. */
  date: string | null;
  /** Missed nights (late) / extra nights (overstay). */
  nights: number;
  /** Late only: false when the booking ends today, so "bill from today" is impossible. */
  canMove: boolean;
  /** Names of the guests concerned (group calls). */
  names: string[];
  /** How many guests the question is about. */
  count: number;
  /** Registrar only: accommodation total as booked. */
  amountNow: string | null;
  /** Registrar only: late = total when billed from today; overstay = the extra amount. */
  amountAlt: string | null;
};
export type ChoiceOption = { id: 'today' | 'booked' | 'extend' | 'close'; body: ChoiceBody; amount: string | null };

const CODES: Record<string, ChoiceKind> = { late_arrival: 'late', overstay: 'overstay' };
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : Number.parseInt(String(v ?? 0), 10) || 0);

/** The question behind a 409 `late_arrival` / `overstay`; null for any other error. */
export function parseChoiceError(e: unknown): ChoiceAsk | null {
  const { code, params } = sanErrorInfo(e);
  const kind = code ? CODES[code] : undefined;
  if (!kind) return null;
  const stays = Array.isArray(params.stays) ? (params.stays as { name?: unknown }[]) : [];
  const late = kind === 'late';
  return {
    kind,
    date: str(late ? params.planned_from : params.planned_to),
    nights: int(late ? params.missed_nights : params.extra_nights),
    canMove: late ? params.can_move !== false : true,
    names: stays.map((s) => str(s?.name)).filter((x): x is string => !!x),
    count: Math.max(1, stays.length),
    amountNow: str(params.amount_now),
    amountAlt: str(late ? params.amount_if_today : params.extra_amount),
  };
}

/** The buttons of the dialog, in order; "bill from today" is left out when the booking cannot move. */
export function choiceOptions(ask: ChoiceAsk): ChoiceOption[] {
  if (ask.kind === 'late') {
    const out: ChoiceOption[] = [];
    if (ask.canMove) out.push({ id: 'today', body: { start: 'today' }, amount: ask.amountAlt });
    out.push({ id: 'booked', body: { start: 'booked' }, amount: ask.amountNow });
    return out;
  }
  return [
    { id: 'extend', body: { extend: true }, amount: ask.amountAlt },
    { id: 'close', body: { extend: false }, amount: ask.amountNow },
  ];
}

/** Asks the user (resolves to the chosen body, or null = cancelled). */
export type AskChoice = (ask: ChoiceAsk) => Promise<ChoiceBody | null>;

/**
 * Runs `call`; on a late-arrival / overstay 409 asks once and repeats the call with the chosen body.
 * Resolves null when the user cancels; any other error is rethrown.
 */
export async function callWithChoice<T>(call: (body: ChoiceBody) => Promise<T>, ask: AskChoice): Promise<T | null> {
  let body: ChoiceBody = {};
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await call(body);
    } catch (e) {
      const q = parseChoiceError(e);
      if (!q) throw e;
      const answer = await ask(q);
      if (!answer) return null;
      body = { ...body, ...answer };
    }
  }
  return null;
}

export type ChoiceBulkResult<T> = { ok: number[]; warnings: unknown[]; failed: { id: number; error: string }[]; cancelled: number[] };

/**
 * Bulk variant: every id runs once without a choice; the ones that came back with the same question are
 * collected and ONE dialog asks for all of them, then only those are retried with the answer.
 */
export async function runBulkWithChoice<T>(
  ids: number[],
  act: (id: number, body: ChoiceBody) => Promise<T>,
  errorText: (e: unknown) => string,
  ask: AskChoice,
  onProgress?: (done: number, total: number) => void,
): Promise<ChoiceBulkResult<T>> {
  const out: ChoiceBulkResult<T> = { ok: [], warnings: [], failed: [], cancelled: [] };
  const asked: { id: number; q: ChoiceAsk; e: unknown }[] = [];
  let done = 0;
  const attempt = async (id: number, body: ChoiceBody, collect: boolean) => {
    try {
      out.warnings.push(await act(id, body));
      out.ok.push(id);
    } catch (e) {
      const q = collect ? parseChoiceError(e) : null;
      if (q) asked.push({ id, q, e });
      else out.failed.push({ id, error: errorText(e) });
    }
  };
  for (const id of ids) {
    await attempt(id, {}, true);
    done += 1;
    onProgress?.(done, ids.length);
  }
  if (asked.length === 0) return out;
  // One question for the whole batch: every stay can move only when each one can (the server re-checks anyway).
  const first = asked[0]!.q;
  const merged: ChoiceAsk = {
    ...first,
    nights: Math.max(...asked.map((a) => a.q.nights)),
    canMove: asked.every((a) => a.q.canMove),
    names: asked.flatMap((a) => a.q.names),
    count: asked.length,
    amountNow: null,
    amountAlt: null,
  };
  const answer = await ask(merged);
  if (!answer) {
    for (const a of asked) {
      out.cancelled.push(a.id);
      out.failed.push({ id: a.id, error: errorText(a.e) });
    }
    return out;
  }
  for (const a of asked) await attempt(a.id, answer, false);
  return out;
}
