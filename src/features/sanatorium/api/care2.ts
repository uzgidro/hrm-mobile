// Network side of the 2026-12-11 round. Reads map «the route is not on this server» (404/405 without a business
// code) to null, so the screens hide the new controls quietly instead of crashing or spinning. The scanned card
// `code` lives only in the arguments of these calls: never stored, never logged.
import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { refusesSpecialist, withoutSpecialist } from '@/api/olderServer';
import { unwrapList } from '@/api/response';
import {
  SANATORIUM_APPOINTMENT_CALL, SANATORIUM_APPOINTMENT_POSTPONE, SANATORIUM_APPOINTMENT_RESTORE, SANATORIUM_APPOINTMENT_START, SANATORIUM_APPOINTMENTS_MISSED, SANATORIUM_GUEST_LAST_STAY, SANATORIUM_MENU_COPY, SANATORIUM_MY_PHRASE, SANATORIUM_MY_PHRASES,
  SANATORIUM_MY_PHRASE_USE, SANATORIUM_MY_PROCEDURE, SANATORIUM_MY_PROCEDURES, SANATORIUM_PROCEDURES_BULK, SANATORIUM_PROCEDURES_SCAN, SANATORIUM_PROCEDURE_TICK,
  SANATORIUM_WEEKLY_SUMMARY, SANATORIUM_GUEST_MEDICAL_HISTORY, SANATORIUM_STAY_ANAMNESIS, SANATORIUM_STAY_CONCLUSION, SANATORIUM_CONCLUSIONS, SANATORIUM_PROCEDURE_NAMES,
  SANATORIUM_PROCEDURE_SCHEDULE, SANATORIUM_TREATMENT_LINE, SANATORIUM_TREATMENTS_MISSED,
} from '@/api/urls';
import { isMissingEndpoint } from '../simple/utils';
import type { Appointment, MenuDay, Procedure } from '../types';
import type { ConclusionPage, ConclusionResult, LateTreat, TreatCall, MedicalHistory, ScheduleWish, BulkItem, CallResult, StartResult, CardScanResult, LastStayResult, MyPhrase, MyProcedure, MyProcedureBody, PhraseField, WeeklySummary } from '../types2';
import { createProcedure } from './mutations';
import { sanKeys } from './queries';

const k2 = (...p: unknown[]) => [...sanKeys.all, 'r2', ...p] as const;
export const round2Keys = {
  myProcedures: () => k2('my-procedures'),
  myPhrases: () => k2('my-phrases'),
  lastStay: (guestId: number) => k2('last-stay', guestId),
  weekly: (day: string) => k2('weekly', day),
  history: (guestId: number) => k2('history', guestId),
  names: () => k2('procedure-names'),
  conclusions: (status: string, q: string) => k2('conclusions', status, q),
};

async function getOrNull<T>(url: string, params?: Record<string, unknown>): Promise<T | null> {
  try {
    return (await apiClient.get<T>(url, params ? { params } : undefined)).data ?? null;
  } catch (e) {
    if (isMissingEndpoint(e)) return null;
    throw e;
  }
}
const quiet = { skipErrorToast: true };

// ── Reads ──
export const fetchMyProcedures = async () => {
  const d = await getOrNull<unknown>(SANATORIUM_MY_PROCEDURES);
  return d == null ? null : unwrapList<MyProcedure>(d);
};
export const fetchMyPhrases = async () => {
  const d = await getOrNull<unknown>(SANATORIUM_MY_PHRASES);
  return d == null ? null : unwrapList<MyPhrase>(d);
};
/** null = an older server (no own lists): the screens fall back to the old single form / no chips. */
export const myProceduresQuery = (enabled = true) => queryOptions({ queryKey: round2Keys.myProcedures(), queryFn: fetchMyProcedures, enabled, retry: false, meta: quiet });
export const myPhrasesQuery = (enabled = true) => queryOptions({ queryKey: round2Keys.myPhrases(), queryFn: fetchMyPhrases, enabled, retry: false, meta: quiet });
export const lastStayQuery = (guestId: number, enabled = true) =>
  queryOptions({ queryKey: round2Keys.lastStay(guestId), queryFn: () => getOrNull<LastStayResult>(SANATORIUM_GUEST_LAST_STAY(guestId)), enabled: enabled && guestId > 0, retry: false, staleTime: 60_000, meta: quiet });
export const weeklyQuery = (day: string, enabled = true) =>
  queryOptions({ queryKey: round2Keys.weekly(day), queryFn: () => getOrNull<WeeklySummary>(SANATORIUM_WEEKLY_SUMMARY, day ? { day } : undefined), enabled, retry: false, meta: quiet });

// ── Writes ──
export const callGuest = (id: number) => apiClient.post<CallResult>(SANATORIUM_APPOINTMENT_CALL(id)).then((r) => r.data);
export const postponeGuest = (id: number) => apiClient.post<CallResult>(SANATORIUM_APPOINTMENT_POSTPONE(id)).then((r) => r.data);
export const startVisit = (id: number) => apiClient.post<StartResult>(SANATORIUM_APPOINTMENT_START(id)).then((r) => r.data);
export const restoreVisit = (id: number) => apiClient.post<Appointment>(SANATORIUM_APPOINTMENT_RESTORE(id)).then((r) => r.data);
/** Only those still open and past their time are marked: the answer says who was. */
export const markMissed = (ids: number[]) => apiClient.post<{ missed?: number[] }>(SANATORIUM_APPOINTMENTS_MISSED, { ids }).then((r) => r.data?.missed ?? []);
// The same steps for a treatment: a course without a time, or a session at a specialist.
export type TreatRef = { kind: LateTreat['kind']; id: number };
export const callTreat = (x: TreatRef) => apiClient.post<TreatCall>(SANATORIUM_TREATMENT_LINE(x.kind, x.id, 'call')).then((r) => r.data);
export const postponeTreat = (x: TreatRef) => apiClient.post<LateTreat>(SANATORIUM_TREATMENT_LINE(x.kind, x.id, 'postpone')).then((r) => r.data);
export const restoreTreat = (x: TreatRef) => apiClient.post(SANATORIUM_TREATMENT_LINE(x.kind, x.id, 'restore')).then((r) => r.data);
export const markTreatsMissed = (body: { courses: number[]; sessions: number[] }) => apiClient.post<{ missed?: number }>(SANATORIUM_TREATMENTS_MISSED, body).then((r) => r.data?.missed ?? 0);
/** `who` = the specialty in words, for a server that does not know the field (see `withoutSpecialist`). */
export const saveMyProcedure = async ({ id, body, who }: { id?: number; body: MyProcedureBody; who?: string | null }): Promise<MyProcedure> => {
  const send = (b: MyProcedureBody) => (id ? apiClient.put<MyProcedure>(SANATORIUM_MY_PROCEDURE(id), b) : apiClient.post<MyProcedure>(SANATORIUM_MY_PROCEDURES, b)).then((r) => r.data);
  try {
    return await send(body);
  } catch (e) {
    if (!refusesSpecialist(e)) throw e;
    return send(withoutSpecialist(body, who));
  }
};
export const deleteMyProcedure = (id: number) => apiClient.delete(SANATORIUM_MY_PROCEDURE(id)).then((r) => r.data);
export const saveMyPhrase = ({ id, body }: { id?: number; body: { field: PhraseField; text: string } }) =>
  (id ? apiClient.put<MyPhrase>(SANATORIUM_MY_PHRASE(id), body) : apiClient.post<MyPhrase>(SANATORIUM_MY_PHRASES, body)).then((r) => r.data);
export const deleteMyPhrase = (id: number) => apiClient.delete(SANATORIUM_MY_PHRASE(id)).then((r) => r.data);
export const markPhraseUsed = (id: number) => apiClient.post(SANATORIUM_MY_PHRASE_USE(id)).then((r) => r.data);

/**
 * Several procedures in one call (all or nothing). An older server answers 404/405: the items are then created
 * one by one with the classic route (not atomic there, but the old single form behaved the same). A server that
 * knows no specialties gets them in words: `who` is aligned with `items`.
 */
export type BulkBody = { stay_id: number; appointment_id?: number; items: BulkItem[]; who?: (string | null)[] };
export async function prescribeBulk({ who, ...body }: BulkBody): Promise<Procedure[]> {
  const send = (items: BulkItem[]) => apiClient.post(SANATORIUM_PROCEDURES_BULK, { ...body, items }).then((r) => unwrapList<Procedure>(r.data));
  const plain = () => body.items.map((it, i) => withoutSpecialist(it, who?.[i]));
  try {
    try {
      return await send(body.items);
    } catch (e) {
      if (!refusesSpecialist(e)) throw e;
      return await send(plain());
    }
  } catch (e) {
    if (!isMissingEndpoint(e)) throw e;
    const out: Procedure[] = [];
    for (const it of plain()) {
      const { preset_id: _p, remember: _r, ...rest } = it;
      out.push(await createProcedure({ stay_id: body.stay_id, ...(body.appointment_id ? { appointment_id: body.appointment_id } : {}), ...rest }));
    }
    return out;
  }
}
/** `code` is the card text as scanned (or the 6-digit ID); POST so it stays out of URLs and access logs. */
export const scanCard = (code: string) => apiClient.post<CardScanResult>(SANATORIUM_PROCEDURES_SCAN, { code: code.trim() }).then((r) => r.data);
export const tickProcedure = ({ id, code, session_id, again }: { id: number; code?: string; session_id?: number; again?: boolean }) =>
  apiClient
    .post(SANATORIUM_PROCEDURE_TICK(id), { ...(code ? { code } : {}), ...(session_id ? { session_id } : {}), ...(again ? { again: true } : {}) })
    .then((r) => r.data as CardScanResult['items'][number]);
export const copyMenu = (body: { source: string; target: string; days?: number; overwrite?: boolean }) =>
  apiClient.post<MenuDay[]>(SANATORIUM_MENU_COPY, body).then((r) => r.data);

const meta = quiet;
function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: sanKeys.all });
}
const hook = <V, R>(fn: (v: V) => Promise<R>) =>
  function useRound2Mutation() {
    const onSuccess = useInvalidate();
    return useMutation({ meta, networkMode: 'always', mutationFn: fn, onSuccess });
  };
export const useCallGuest = hook(callGuest);
export const usePostponeGuest = hook(postponeGuest);
export const useRestoreVisit = hook(restoreVisit);
export const useMarkMissed = hook(markMissed);
export const useCallTreat = hook(callTreat);
export const usePostponeTreat = hook(postponeTreat);
export const useRestoreTreat = hook(restoreTreat);
export const useMarkTreatsMissed = hook(markTreatsMissed);
export const useSaveMyProcedure = hook(saveMyProcedure);
export const useDeleteMyProcedure = hook(deleteMyProcedure);
export const useSaveMyPhrase = hook(saveMyPhrase);
export const useDeleteMyPhrase = hook(deleteMyPhrase);
export const usePrescribeBulk = hook(prescribeBulk);
export const useCopyMenu = hook(copyMenu);
/** A scan only reads; a tick changes a session, so its answer refreshes the lists but not the scanned card (kept by the screen). */
export function useScanCard() {
  return useMutation({ meta, networkMode: 'always', mutationFn: scanCard });
}
export function useTickProcedure() {
  return useMutation({ meta, networkMode: 'always', mutationFn: tickProcedure });
}

// ── Part 2: history, conclusions, the reception's treatments ──
/** The guest's whole history; a person who may not read it (404 / 403) or an older server gets null: nothing is drawn. */
async function historyOrNull(guestId: number): Promise<MedicalHistory | null> {
  try {
    return (await apiClient.get<MedicalHistory>(SANATORIUM_GUEST_MEDICAL_HISTORY(guestId))).data ?? null;
  } catch (e) {
    const status = (e as { response?: { status?: number } } | undefined)?.response?.status;
    if (status === 404 || status === 403 || status === 405) return null;
    throw e;
  }
}
export const medicalHistoryQuery = (guestId: number, enabled = true) =>
  queryOptions({ queryKey: round2Keys.history(guestId), queryFn: () => historyOrNull(guestId), enabled: enabled && guestId > 0, retry: false, meta: quiet });
export const saveAnamnesis = ({ stayId, body }: { stayId: number; body: { complaint?: string; conditions?: string } }) =>
  apiClient.patch(SANATORIUM_STAY_ANAMNESIS(stayId), body).then((r) => r.data);
/** `seenAt` = `conclusion.at` as read (null when there was none): another manager's meanwhile write answers 409 `conclusion_changed`. */
export const saveConclusion = ({ stayId, result, text, seenAt }: { stayId: number; result: ConclusionResult; text: string; seenAt: string | null }) =>
  apiClient.put(SANATORIUM_STAY_CONCLUSION(stayId), { result, text, seen_at: seenAt }).then((r) => r.data);
/** The registrar's list of own-style treatments (same shape as the doctor's, without counters that matter). */
export const procedureNamesQuery = (enabled = true) =>
  queryOptions({
    queryKey: round2Keys.names(),
    queryFn: async () => {
      const d = await getOrNull<unknown>(SANATORIUM_PROCEDURE_NAMES);
      return d == null ? null : unwrapList<MyProcedure>(d);
    },
    enabled, retry: false, meta: quiet,
  });
export const conclusionsQuery = (status: 'waiting' | 'done', q: string, enabled = true) =>
  infiniteQueryOptions({
    queryKey: round2Keys.conclusions(status, q),
    queryFn: async ({ pageParam }) => (await apiClient.get<ConclusionPage>(SANATORIUM_CONCLUSIONS, { params: { status, ...(q.trim() ? { q: q.trim() } : {}), page: pageParam, size: 20 } })).data,
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page * last.size < last.total ? last.page + 1 : undefined),
    enabled, retry: false, meta: quiet,
  });

export type ScheduleOutcome = { procedures: Procedure[]; unplaced: string[]; placed: number };
/**
 * The reception's treatments: the bulk call, then (only for rows with a cabinet) one schedule call each, in the order
 * sent. A failed schedule call never loses the treatment: its name goes to `unplaced`.
 */
export async function prescribeAndSchedule(
  body: { stay_id: number; items: BulkItem[] }, wishes: (ScheduleWish | null)[], start: string,
): Promise<ScheduleOutcome> {
  const procedures = await prescribeBulk(body);
  const unplaced: string[] = [];
  let placed = 0;
  for (let i = 0; i < procedures.length; i += 1) {
    const w = wishes[i];
    const p = procedures[i];
    if (!w || !p) continue;
    try {
      const r = await apiClient.post<{ scheduled?: unknown[]; unscheduled?: number }>(SANATORIUM_PROCEDURE_SCHEDULE(p.id), {
        room_id: w.room_id, start_date: start, ...(w.preferred_time ? { preferred_time: w.preferred_time } : {}), sessions: null, per_day: w.per_day,
      });
      placed += r.data.scheduled?.length ?? 0;
      if ((r.data.unscheduled ?? 0) > 0) unplaced.push(p.name);
    } catch {
      unplaced.push(p.name);
    }
  }
  return { procedures, unplaced, placed };
}
export const useSaveAnamnesis = hook(saveAnamnesis);
export const useSaveConclusion = hook(saveConclusion);
export const usePrescribeAndSchedule = hook(({ body, wishes, start }: { body: { stay_id: number; items: BulkItem[] }; wishes: (ScheduleWish | null)[]; start: string }) => prescribeAndSchedule(body, wishes, start));
