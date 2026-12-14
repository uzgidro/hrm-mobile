// Write side of the sanatorium module. Bodies are STRICT on the server (unknown key -> 422).
// Credentials returned by `acceptRequest` are handed to the caller once and never cached:
// the mutation is `reset()` by the screen right after it has read the result.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { isMissingEndpoint } from '../simple/utils';
import { oldReferBody, planFallback, type ReferralOutcome } from '../utils/referrals';
import type { ChoiceBody } from '../utils/stayChoice';
import {
  SANATORIUM_APPOINTMENT,
  SANATORIUM_APPOINTMENT_REFERRALS,
  SANATORIUM_APPOINTMENTS,
  SANATORIUM_APPOINTMENT_FINISH,
  SANATORIUM_FAMILIES,
  SANATORIUM_FAMILY,
  SANATORIUM_FAMILY_MEMBER,
  SANATORIUM_FAMILY_MEMBERS,
  SANATORIUM_GUESTS,
  SANATORIUM_GUEST,
  SANATORIUM_GUEST_CREDENTIALS,
  SANATORIUM_GUEST_MERGE,
  SANATORIUM_REQUESTS,
  SANATORIUM_ROOM,
  SANATORIUM_ROOM_PHOTO,
  SANATORIUM_ROOM_PHOTOS,
  SANATORIUM_ROOM_PHOTO_ORDER,
  SANATORIUM_ROOMS,
  SANATORIUM_SETTINGS,
  SANATORIUM_SPECIALTIES,
  SANATORIUM_SPECIALTY,
  SANATORIUM_STAFF,
  SANATORIUM_STAFF_ONE,
  SANATORIUM_STAYS,
  SANATORIUM_STAY,
  SANATORIUM_STAY_CANCEL,
  SANATORIUM_STAY_PAYMENT,
  SANATORIUM_APPOINTMENT_NOTIFIED,
  SANATORIUM_APPOINTMENT_REFER,
  SANATORIUM_MENU,
  SANATORIUM_PROCEDURE,
  SANATORIUM_PROCEDURES,
  SANATORIUM_QR_RESOLVE,
  SANATORIUM_REQUEST_ACCEPT,
  SANATORIUM_REQUEST_REJECT,
  SANATORIUM_STAY_CHECK_IN,
  SANATORIUM_STAY_CHECK_OUT,
  SANATORIUM_STAY_UNDO,
  SANATORIUM_STAY_EARLY_LEAVE,
} from '@/api/urls';
import { appendFile } from '@/api/formFile';
import type { Credentials, GuestType, Meal, Procedure, QrResolveResult, ReferralTarget, RoomPhoto, Stay } from '../types';
import { sanKeys } from './queries';

export type AcceptBody = {
  guest_type: GuestType;
  room_id: number | null;
  planned_from: string;
  planned_to: string;
  with_meals: boolean;
  child_discount: boolean;
  /** Billed by the price with treatment (absent = by the guest type). */
  with_treatment?: boolean;
  /** Registrar's decision after a 409 possible_duplicate / identity_mismatch of the requester. */
  guest_id?: number;
  force_new?: boolean;
  confirm_identity?: boolean;
};
export type ReferBody = {
  specialty_id?: number;
  doctor_staff_id?: number;
  scheduled_at: string;
  duration_min: number;
  referral_note?: string;
};
export type ProcedureBody = {
  stay_id: number;
  appointment_id?: number;
  name: string;
  sessions_total: number;
  start_date?: string;
  end_date?: string;
  time_text?: string;
  place?: string;
  notes?: string;
};
export type MenuItemBody = { menu_date: string; meal: Meal; dishes: string; diet_items: { diet_id: number | null; dishes: string }[] };

/** `body`: the answer to a 409 late_arrival / overstay (`start` / `extend`); without it the server decides or asks. */
export type StayStepArg = number | { id: number; body?: ChoiceBody };
const stepArg = (a: StayStepArg): [number, ChoiceBody | undefined] => (typeof a === 'number' ? [a, undefined] : [a.id, a.body]);
const bodyArg = (b?: ChoiceBody): [ChoiceBody] | [] => (b && Object.keys(b).length ? [b] : []);
export const checkIn = (a: StayStepArg) => {
  const [id, body] = stepArg(a);
  return apiClient.post<Stay>(SANATORIUM_STAY_CHECK_IN(id), ...bodyArg(body)).then((r) => r.data);
};
export const checkOut = (a: StayStepArg) => {
  const [id, body] = stepArg(a);
  return apiClient.post<Stay>(SANATORIUM_STAY_CHECK_OUT(id), ...bodyArg(body)).then((r) => r.data);
};
/** Takes back the stay's last check-in / check-out / early leave / cancel (same day only). */
export const undoStay = (id: number) =>
  apiClient.post<Stay & { warnings?: { code: string; room_number?: string | null; task_status?: string }[] }>(SANATORIUM_STAY_UNDO(id)).then((r) => r.data);
/** `whole_group` = every in-house member who would stay longer than `leave_date` leaves too (answer carries `stays`). */
export const earlyLeave = ({ id, leave_date, reason, whole_group }: { id: number; leave_date: string; reason: string; whole_group?: boolean }) =>
  apiClient.post<Stay & { stays?: Stay[] }>(SANATORIUM_STAY_EARLY_LEAVE(id), { leave_date, reason, ...(whole_group ? { whole_group: true } : {}) }).then((r) => r.data);
/** POST so the (secret) code stays out of URLs and access logs. */
export const resolveGuestQr = (code: string) =>
  apiClient.post<QrResolveResult>(SANATORIUM_QR_RESOLVE, { code: code.trim() }).then((r) => r.data);
export const finishAppointment = ({ id, ...body }: { id: number; complaint: string | null; diagnosis: string | null; recommendation: string | null }) =>
  apiClient.post(SANATORIUM_APPOINTMENT_FINISH(id), body).then((r) => r.data);
export const referAppointment = ({ id, body }: { id: number; body: ReferBody }) =>
  apiClient.post(SANATORIUM_APPOINTMENT_REFER(id), body).then((r) => r.data);
/**
 * Several doctors at once (all or nothing on the server). An older server answers 404/405: then only the targets
 * WITH a time go through the one-by-one /refer and the rest are reported as skipped.
 */
export async function referMany({ id, targets, referral_note }: { id: number; targets: ReferralTarget[]; referral_note?: string }): Promise<ReferralOutcome> {
  try {
    const r = await apiClient.post<unknown[]>(SANATORIUM_APPOINTMENT_REFERRALS(id), { targets, ...(referral_note ? { referral_note } : {}) });
    return { sent: Array.isArray(r.data) ? r.data.length : targets.length, skipped: 0, oldServer: false };
  } catch (e) {
    if (!isMissingEndpoint(e)) throw e;
    const { timed, queued } = planFallback(targets);
    for (const x of timed) await apiClient.post(SANATORIUM_APPOINTMENT_REFER(id), oldReferBody(x, referral_note));
    return { sent: timed.length, skipped: queued.length, oldServer: true };
  }
}
export const markNurseNotified = (id: number) => apiClient.post(SANATORIUM_APPOINTMENT_NOTIFIED(id)).then((r) => r.data);
export const createProcedure = (body: ProcedureBody) => apiClient.post<Procedure>(SANATORIUM_PROCEDURES, body).then((r) => r.data);
export const updateProcedure = ({ id, body }: { id: number; body: Record<string, unknown> }) =>
  apiClient.patch<Procedure>(SANATORIUM_PROCEDURE(id), body).then((r) => r.data);
export const putMenu = (items: MenuItemBody[]) => apiClient.put(SANATORIUM_MENU, { items }).then((r) => r.data);
export const acceptRequest = ({ id, body }: { id: number; body: AcceptBody }) =>
  apiClient
    .post<{ guest: { id: number; full_name: string }; stay: Stay; credentials: Credentials | null }>(SANATORIUM_REQUEST_ACCEPT(id), body)
    .then((r) => r.data);
export const rejectRequest = ({ id, reason }: { id: number; reason: string }) =>
  apiClient.post(SANATORIUM_REQUEST_REJECT(id), { reason }).then((r) => r.data);

// ── Registrar-side writes (bodies mirror the strict server schemas) ──
export type Json = Record<string, unknown>;
export const saveSettings = (body: Json) => apiClient.patch(SANATORIUM_SETTINGS, body).then((r) => r.data);
export const saveSpecialty = ({ id, body }: { id?: number; body: Json }) =>
  (id ? apiClient.put(SANATORIUM_SPECIALTY(id), body) : apiClient.post(SANATORIUM_SPECIALTIES, body)).then((r) => r.data);
export const saveStaff = ({ id, body }: { id?: number; body: Json }) =>
  (id ? apiClient.put(SANATORIUM_STAFF_ONE(id), body) : apiClient.post(SANATORIUM_STAFF, body)).then((r) => r.data);
export const saveRoom = ({ id, body }: { id?: number; body: Json }) =>
  (id ? apiClient.put(SANATORIUM_ROOM(id), body) : apiClient.post(SANATORIUM_ROOMS, body)).then((r) => r.data);
/** Create returns `credentials` (password shown once); update does not. */
export const saveGuest = ({ id, body }: { id?: number; body: Json }) =>
  (id ? apiClient.put(SANATORIUM_GUEST(id), body) : apiClient.post(SANATORIUM_GUESTS, body)).then((r) => r.data);
/** Card `id` is merged INTO `into_id` and deleted; the answer is the kept card. */
export const mergeGuests = ({ id, into_id }: { id: number; into_id: number }) =>
  apiClient.post<{ guest: { id: number; full_name: string }; moved?: Record<string, number> }>(SANATORIUM_GUEST_MERGE(id), { into_id }).then((r) => r.data);
export const resetCredentials = (id: number) => apiClient.post<Credentials>(SANATORIUM_GUEST_CREDENTIALS(id)).then((r) => r.data);
export const saveFamily = ({ id, body }: { id?: number; body: Json }) =>
  (id ? apiClient.put(SANATORIUM_FAMILY(id), body) : apiClient.post(SANATORIUM_FAMILIES, body)).then((r) => r.data);
export const addFamilyMember = ({ id, guest_id, relation }: { id: number; guest_id: number; relation: string }) =>
  apiClient.post(SANATORIUM_FAMILY_MEMBERS(id), { guest_id, relation }).then((r) => r.data);
export const removeFamilyMember = ({ id, guest_id }: { id: number; guest_id: number }) =>
  apiClient.delete(SANATORIUM_FAMILY_MEMBER(id, guest_id)).then((r) => r.data);
export const createWalkIn = (body: Json) => apiClient.post(SANATORIUM_REQUESTS, body).then((r) => r.data);
export const createStays = (body: Json) => apiClient.post<Stay[]>(SANATORIUM_STAYS, body).then((r) => r.data);
export const updateStay = ({ id, body }: { id: number; body: Json }) => apiClient.patch<Stay>(SANATORIUM_STAY(id), body).then((r) => r.data);
export const updatePayment = ({ id, body }: { id: number; body: Json }) =>
  apiClient.patch<Stay>(SANATORIUM_STAY_PAYMENT(id), body).then((r) => r.data);
export const cancelStay = ({ id, reason }: { id: number; reason: string }) =>
  apiClient.post<Stay & { warnings?: unknown[] }>(SANATORIUM_STAY_CANCEL(id), { reason }).then((r) => r.data);
export const createAppointment = (body: Json) => apiClient.post(SANATORIUM_APPOINTMENTS, body).then((r) => r.data);
/** Only while `scheduled`; never send `status: "done"` (the server answers `use_finish`). */
export const patchAppointment = ({ id, body }: { id: number; body: Json }) =>
  apiClient.patch(SANATORIUM_APPOINTMENT(id), body).then((r) => r.data);

/** One image per request (multipart `file`); the caller uploads several one after another. */
export async function uploadRoomPhoto({ roomId, uri, name, mimeType }: { roomId: number; uri: string; name: string; mimeType: string }): Promise<RoomPhoto> {
  const fd = new FormData();
  await appendFile(fd, 'file', { uri, name, mimeType });
  return apiClient.post<RoomPhoto>(SANATORIUM_ROOM_PHOTOS(roomId), fd, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
}
export const deleteRoomPhoto = ({ roomId, photoId }: { roomId: number; photoId: number }) =>
  apiClient.delete(SANATORIUM_ROOM_PHOTO(roomId, photoId)).then((r) => r.data);
/** `ids` = every photo id of the room in the new order; the first one is the cover. */
export const reorderRoomPhotos = ({ roomId, ids }: { roomId: number; ids: number[] }) =>
  apiClient.put<RoomPhoto[]>(SANATORIUM_ROOM_PHOTO_ORDER(roomId), { ids }).then((r) => r.data);

const meta = { skipErrorToast: true };

/** Every sanatorium list/card goes stale after any write — one broad invalidation keeps it simple. */
function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: sanKeys.all });
}

const hook = <V, R>(fn: (v: V) => Promise<R>) =>
  function useSanMutation() {
    const onSuccess = useInvalidate();
    return useMutation({ meta, networkMode: 'always', mutationFn: fn, onSuccess });
  };

export const useCheckIn = hook(checkIn);
export const useCheckOut = hook(checkOut);
export const useUndoStay = hook(undoStay);
export const useEarlyLeave = hook(earlyLeave);
export const useFinishAppointment = hook(finishAppointment);
export const useReferAppointment = hook(referAppointment);
export const useReferMany = hook(referMany);
export const useNurseNotified = hook(markNurseNotified);
export const useCreateProcedure = hook(createProcedure);
export const useUpdateProcedure = hook(updateProcedure);
export const usePutMenu = hook(putMenu);
export const useAcceptRequest = hook(acceptRequest);
export const useRejectRequest = hook(rejectRequest);
export function useResolveGuestQr() {
  return useMutation({ meta, networkMode: 'always', mutationFn: resolveGuestQr });
}

export const useSaveSettings = hook(saveSettings);
export const useSaveSpecialty = hook(saveSpecialty);
export const useSaveStaff = hook(saveStaff);
export const useSaveRoom = hook(saveRoom);
export const useSaveGuest = hook(saveGuest);
export const useResetCredentials = hook(resetCredentials);
export const useMergeGuests = hook(mergeGuests);
export const useSaveFamily = hook(saveFamily);
export const useAddFamilyMember = hook(addFamilyMember);
export const useRemoveFamilyMember = hook(removeFamilyMember);
export const useCreateWalkIn = hook(createWalkIn);
export const useCreateStays = hook(createStays);
export const useUpdateStay = hook(updateStay);
export const useUpdatePayment = hook(updatePayment);
export const useCancelStay = hook(cancelStay);
export const useCreateAppointment = hook(createAppointment);
export const usePatchAppointment = hook(patchAppointment);
export const useUploadRoomPhoto = hook(uploadRoomPhoto);
export const useDeleteRoomPhoto = hook(deleteRoomPhoto);
export const useReorderRoomPhotos = hook(reorderRoomPhotos);
