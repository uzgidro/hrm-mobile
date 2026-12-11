// Network side of the 2026-12-11 round. Reads map «the route is not on this server» (404/405 without a business
// code) to null, so the screens hide the new controls quietly instead of crashing or spinning. The scanned card
// `code` lives only in the arguments of these calls: never stored, never logged.
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import {
  SANATORIUM_APPOINTMENT_CALL, SANATORIUM_APPOINTMENT_POSTPONE, SANATORIUM_GUEST_LAST_STAY, SANATORIUM_MENU_COPY, SANATORIUM_MY_PHRASE, SANATORIUM_MY_PHRASES,
  SANATORIUM_MY_PHRASE_USE, SANATORIUM_MY_PROCEDURE, SANATORIUM_MY_PROCEDURES, SANATORIUM_PROCEDURES_BULK, SANATORIUM_PROCEDURES_SCAN, SANATORIUM_PROCEDURE_TICK,
  SANATORIUM_WEEKLY_SUMMARY,
} from '@/api/urls';
import { isMissingEndpoint } from '../simple/utils';
import type { MenuDay, Procedure } from '../types';
import type { BulkItem, CallResult, CardScanResult, LastStayResult, MyPhrase, MyProcedure, MyProcedureBody, PhraseField, WeeklySummary } from '../types2';
import { createProcedure } from './mutations';
import { sanKeys } from './queries';

const k2 = (...p: unknown[]) => [...sanKeys.all, 'r2', ...p] as const;
export const round2Keys = {
  myProcedures: () => k2('my-procedures'),
  myPhrases: () => k2('my-phrases'),
  lastStay: (guestId: number) => k2('last-stay', guestId),
  weekly: (day: string) => k2('weekly', day),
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
export const saveMyProcedure = ({ id, body }: { id?: number; body: MyProcedureBody }) =>
  (id ? apiClient.put<MyProcedure>(SANATORIUM_MY_PROCEDURE(id), body) : apiClient.post<MyProcedure>(SANATORIUM_MY_PROCEDURES, body)).then((r) => r.data);
export const deleteMyProcedure = (id: number) => apiClient.delete(SANATORIUM_MY_PROCEDURE(id)).then((r) => r.data);
export const saveMyPhrase = ({ id, body }: { id?: number; body: { field: PhraseField; text: string } }) =>
  (id ? apiClient.put<MyPhrase>(SANATORIUM_MY_PHRASE(id), body) : apiClient.post<MyPhrase>(SANATORIUM_MY_PHRASES, body)).then((r) => r.data);
export const deleteMyPhrase = (id: number) => apiClient.delete(SANATORIUM_MY_PHRASE(id)).then((r) => r.data);
export const markPhraseUsed = (id: number) => apiClient.post(SANATORIUM_MY_PHRASE_USE(id)).then((r) => r.data);

/**
 * Several procedures in one call (all or nothing). An older server answers 404/405: the items are then created
 * one by one with the classic route (not atomic there, but the old single form behaved the same).
 */
export async function prescribeBulk(body: { stay_id: number; appointment_id?: number; items: BulkItem[] }): Promise<Procedure[]> {
  try {
    return unwrapList<Procedure>((await apiClient.post(SANATORIUM_PROCEDURES_BULK, body)).data);
  } catch (e) {
    if (!isMissingEndpoint(e)) throw e;
    const out: Procedure[] = [];
    for (const it of body.items) {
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
