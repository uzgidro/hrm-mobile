import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { invalidateAfterAction, invalidateAfterDelete } from '@/lib/invalidateAfterAction';
import {
  LETTER_CREATE, LETTER_SIGN, LETTER_REJECT, LETTER_UPLOAD_ATTACHMENT,
  LETTER_SUBMIT_REPORT, LETTER_RESET_REPORT, LETTER_UPLOAD_REPORT,
  LETTER_CONFIRM_RETURN, LETTER_SELF_CONFIRM_RETURN, LETTER_RETURN_DATE, LETTER_SUBMIT_TRIP,
  LETTER_APPROVE_TRIP_REGISTRATION,
  LETTER_APPROVE_REPORT, LETTER_APPROVE_GUVOHNOMA,
  LETTER_CONFIRM_REGISTRATION,
  LETTER_AGREE, LETTER_DISAGREE, LETTER_SUBMIT_AGREEMENT, LETTER_SEND_TO_REGISTRY,
  LETTER_RETURN, LETTER_RETURN_REPORT, LETTER_CANCEL_TRIP, LETTER_DETAIL,
  LETTER_EXTEND_TRIP, LETTER_APPROVE_EXTENSION, LETTER_REJECT_EXTENSION,
  LETTER_BASIS_DECREE,
  LETTER_TRIP_MOVEMENTS,
  LETTER_TRIP_VEHICLE,
} from '@/api/urls';
import { appendFile } from '@/api/formFile';
import type { PickedFile } from '@/components/AttachmentField';
import { letterKeys } from './queries';

interface ConfirmReturnForm {
  return_date: string;
  note?: string | null;
}

// ── Sign / reject request functions (pure; unit-testable without React) ───────
// Both are a bare POST with NO body — exactly what the old letter-detail
// `run()` closures issued (`apiClient.post(LETTER_SIGN(id))`).

export function signLetter(id: number): Promise<unknown> {
  return apiClient.post(LETTER_SIGN(id)).then((r) => r.data);
}

// The server stores `reason` as the letter's rejection_reason (accepted
// since 2026-09-11; the route took no body before, and the reason web users
// typed was discarded). Sent only when given, so the body-less call stays.
export function rejectLetter(id: number, reason?: string): Promise<unknown> {
  const trimmed = reason?.trim();
  return apiClient.post(LETTER_REJECT(id), trimmed ? { reason: trimmed } : undefined).then((r) => r.data);
}

// ── Create ────────────────────────────────────────────────────────────────────
// The letter payload is loosely typed on the backend (its shape depends on the
// letter_type); the create screen assembles it. We keep it as a record so no
// field is dropped.
type CreateLetterPayload = Record<string, unknown>;

// ── Tahrirlash (PATCH /letters/{id}) ─────────────────────────────────────────
// Mobilда hujjatni TAHRIRLASH umuman yo'q edi (webda "Tahrirlash" tugmasi bor):
// qaytarilgan bildirgi/arizani yoki yuborilmagan safarni telefondan tuzatib
// bo'lmasdi. Backend oqim maydonlarini (status/is_stamped/letter_number/…)
// PATCH orqali qabul QILMAYDI — faqat forma maydonlari yuboriladi.
export async function updateLetter(
  id: number,
  payload: CreateLetterPayload,
  files: PickedFile[] = [],
  onFilesError?: () => void
): Promise<number> {
  await apiClient.patch(LETTER_DETAIL(id), payload);
  if (files.length) {
    const fd = new FormData();
    try {
      await appendFile(fd, 'file', files[0]);
      await apiClient.post(LETTER_UPLOAD_ATTACHMENT(id), fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    } catch {
      onFilesError?.();
    }
  }
  return id;
}

export function useUpdateLetter() {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (args: {
      id: number; payload: CreateLetterPayload; files?: PickedFile[]; onFilesError?: () => void;
    }) => updateLetter(args.id, args.payload, args.files, args.onFilesError),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// Creates the letter, then (best-effort) uploads a single attachment as
// multipart to the upload-attachment endpoint — preserving the old screen's
// exact FormData (single `file` field, LETTER_UPLOAD_ATTACHMENT flow) and the
// behavior where a failed upload does NOT fail create. `onFilesError` lets the
// caller surface the "Xat saqlandi, lekin ilova yuklanmadi" note.
export async function createLetter(
  payload: CreateLetterPayload,
  files: PickedFile[] = [],
  onFilesError?: () => void
): Promise<number> {
  const res = await apiClient.post(LETTER_CREATE, payload);
  const letterId = res.data.id;
  if (files.length) {
    const fd = new FormData();
    try {
      await appendFile(fd, 'file', files[0]);
      await apiClient.post(LETTER_UPLOAD_ATTACHMENT(letterId), fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    } catch {
      onFilesError?.();
    }
  }
  return letterId;
}

// ── Business-trip report (xizmat safari, OLD flow) ────────────────────────────
// Plain-form submission: the employee types date/summary/task/content and the
// backend builds the DOCX server-side. report_number is NEVER sent (auto). Empty
// optional fields go out as null (web LetterReportDrawer parity); report_content
// is the required body (the caller/UI enforces non-empty).
interface ReportForm {
  report_date?: string;
  report_summary?: string;
  report_task?: string;
  report_content: string;
  /** Web LetterReportDrawer parity: the leader who will review the report may
   *  be changed at submission (backend `_assert_valid_management_signer`).
   *  Omitted = keep the trip's management signer. */
  management_signer_id?: number | null;
}

export function submitReport(id: number, form: ReportForm): Promise<unknown> {
  const body = {
    report_date: form.report_date || null,
    report_summary: form.report_summary || null,
    report_task: form.report_task || null,
    report_content: form.report_content,
    ...(form.management_signer_id ? { management_signer_id: form.management_signer_id } : {}),
  };
  return apiClient.post(LETTER_SUBMIT_REPORT(id), body).then((r) => r.data);
}

// Re-open a submitted report for editing (report_submitted → management_approved).
export function resetReport(id: number): Promise<unknown> {
  return apiClient.post(LETTER_RESET_REPORT(id)).then((r) => r.data);
}

// Optional: attach a single file report instead of / in addition to the text
// (same multipart shape as the letter attachment upload).
export async function uploadReport(id: number, file: PickedFile): Promise<unknown> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  return apiClient
    .post(LETTER_UPLOAD_REPORT(id), fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    .then((r) => r.data);
}

// ── Thin mutation hooks ───────────────────────────────────────────────────────
// Each invalidates the whole letter subtree on success (one call refreshes the
// list and any open detail via the hierarchical key). The detail screen uses
// `useLetterActions` for its busy/toast orchestration; these remain available
// for callers that only need fire-and-invalidate.

export function useCreateLetter() {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (args: { payload: CreateLetterPayload; files?: PickedFile[]; onFilesError?: () => void }) =>
      createLetter(args.payload, args.files, args.onFilesError),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useSubmitReport(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (form: ReportForm) => submitReport(id, form),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useResetReport(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: () => resetReport(id),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Business-trip movements + return confirmation ─────────────────────────────
// confirm-return sets is_trip_confirmed on the backend, which unblocks the
// report stage (canSubmitReport in letterStatus). note is normalized to null so
// an empty input matches the web's omitted-optional behavior.
export function confirmReturn(id: number, form: ConfirmReturnForm): Promise<unknown> {
  return apiClient
    .post(LETTER_CONFIRM_RETURN(id), { return_date: form.return_date, note: form.note ?? null })
    .then((r) => r.data);
}

export function useConfirmReturn(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (form: ConfirmReturnForm) => confirmReturn(id, form),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Xodimning O'ZI safarni yakunlashi (Face ID) ───────────────────────────────
// KADR "Keldi" tugmasining xodim tomonidagi juftligi (backend 2026-08-19).
// ODATDA TANASIZ POST: qaytish sanasini SERVER o'zi qo'yadi — u xodim o'z
// filiali turniketidan (Face ID) o'tgan sana; mijoz yuborgan sana e'tiborga
// OLINMAYDI. Server sharti bajarilmasa 400 `face_id_required` qaytadi.
//
// ISTISNO (backend 2026-08-21): SODDALASHTIRILGAN tartibdagi xodim (rais va
// yordamchilari) turniketdan o'tmasligi mumkin — u holda `self_finish_date`
// bo'sh keladi va sanani XODIMNING O'ZI belgilaydi. Faqat SHU holatda sana
// yuboriladi (web'dagi bilan bir xil qoida).
export function selfConfirmReturn(id: number, returnDate?: string | null): Promise<unknown> {
  const body = returnDate ? { return_date: returnDate } : {};
  return apiClient.post(LETTER_SELF_CONFIRM_RETURN(id), body).then((r) => r.data);
}

export function useSelfConfirmReturn(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (returnDate?: string | null) => selfConfirmReturn(id, returnDate),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── KADR kelgan sanani TUZATADI (backend 2026-08-19) ─────────────────────────
// "Keldi" sanani BIR MARTA qo'yadi; bu esa keyingi tuzatish uchun — guvohnoma va
// tabel xato sana bilan qolib ketmasin. Har qanday bosqichda ishlaydi (yakunlangan
// safarda ham). Server tekshiradi: kelajakdagi va safar boshlanishidan oldingi
// sana 400 beradi.
export function updateReturnDate(id: number, returnDate: string): Promise<unknown> {
  return apiClient.patch(LETTER_RETURN_DATE(id), { return_date: returnDate }).then((r) => r.data);
}

export function useUpdateReturnDate(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: (returnDate: string) => updateReturnDate(id, returnDate),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── BILDIRGI/ARIZA kelishuv oqimi ───────────────────────────────────────────
// Bu hujjatlar IMZOLANMAYDI: backend `/sign` ga 400 `use_agreement_flow` beradi.
// Kelishuvchi agree/disagree qiladi va IZOH MAJBURIY (static.uz talabi —
// `LetterAgreementAction.comment` min_length=1), shu bois bo'sh izoh bilan
// so'rov umuman yuborilmaydi.
export function agreeLetter(id: number, comment: string): Promise<unknown> {
  return apiClient.post(LETTER_AGREE(id), { comment }).then((r) => r.data);
}

export function disagreeLetter(id: number, comment: string): Promise<unknown> {
  return apiClient.post(LETTER_DISAGREE(id), { comment }).then((r) => r.data);
}

// Muallif qoralamani kelishuvchilarga yuboradi: draft → pending_agreement
// (kelishuvchisiz bildirgi — to'g'ridan ro'yxatga).
export function submitAgreementLetter(id: number): Promise<unknown> {
  return apiClient.post(LETTER_SUBMIT_AGREEMENT(id)).then((r) => r.data);
}

// Hammasi kelishgach muallif hujjatni DEVONXONAGA yuboradi.
export function sendLetterToRegistry(id: number): Promise<unknown> {
  return apiClient.post(LETTER_SEND_TO_REGISTRY(id)).then((r) => r.data);
}

export function useAgreeLetter(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: ({ agreed, comment }: { agreed: boolean; comment: string }) =>
      (agreed ? agreeLetter : disagreeLetter)(id, comment),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useSubmitAgreement(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: () => submitAgreementLetter(id),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useSendToRegistry(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Chaqiruvchi xatoni O'ZI toast qiladi (aniq matn bilan) — global toast
    // o'chiriladi, aks holda bitta xato uchun ikki toast chiqardi.
    meta: { skipErrorToast: true },
    mutationFn: () => sendLetterToRegistry(id),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Devonxona confirm-registration (Tasdiqlash) ───────────────────────────────
// A stamped bildirgi/ariza/xizmat safari waits at pending_registration until the
// chancellery confirms it. Both fields are optional — an empty value keeps the
// auto-assigned number/date; a changed number re-draws the stamp and is
// duplicate-checked server-side. Agreement → registered; trip → management_approved.
interface ConfirmRegistrationForm {
  registered_number?: string | null;
  registered_date?: string | null;
}

export function confirmRegistration(id: number, form: ConfirmRegistrationForm): Promise<unknown> {
  const body: Record<string, unknown> = {};
  if (form.registered_number != null && form.registered_number !== '') body.registered_number = form.registered_number;
  if (form.registered_date) body.registered_date = form.registered_date;
  return apiClient.post(LETTER_CONFIRM_REGISTRATION(id), body).then((r) => r.data);
}

export function useConfirmRegistration(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (form: ConfirmRegistrationForm) => confirmRegistration(id, form),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Business-trip submit (xodim "Yuborish": draft → pending) ──────────────────
// Bare POST, no body — the backend generates the number/date (and, for the NEW
// flow, the guvohnoma) server-side. The client never enters a manual decree
// number, so the NEW-flow attachment requirement never applies here.
export function submitTrip(id: number): Promise<unknown> {
  return apiClient.post(LETTER_SUBMIT_TRIP(id)).then((r) => r.data);
}

export function useSubmitTrip(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: () => submitTrip(id),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Leadership approvals (xizmat safari) ──────────────────────────────────────
// Bare POSTs, no body. Whether the current user may call each is decided by the
// backend and surfaced as letter.available_actions.can_approve_* (see tripStatus)
// — the client only shows the button; the backend still 403s on every call.

// Devonxona ro'yxatga olgandan keyingi RAHBAR tasdig'i
// (registered_pending_rahbar → management_approved). Backend ruxsatni
// `_is_trip_approver` bilan tekshiradi: xodim TANLAGAN rahbariyat imzolovchisi
// yoki filialga biriktirilgan direktor/o'rinbosar (asosiy filialda — qat'iy
// lavozim). Mijoz tomonidagi darvoza `canApproveTripRegistration` da.
export function approveTripRegistration(id: number): Promise<unknown> {
  return apiClient.post(LETTER_APPROVE_TRIP_REGISTRATION(id)).then((r) => r.data);
}
export function approveReport(id: number): Promise<unknown> {
  return apiClient.post(LETTER_APPROVE_REPORT(id)).then((r) => r.data);
}
export function approveGuvohnoma(id: number): Promise<unknown> {
  return apiClient.post(LETTER_APPROVE_GUVOHNOMA(id)).then((r) => r.data);
}

// ── DEVONXONA / KADR amallari ────────────────────────────────────────────────
// Bularning uchtasi ham mobilда umuman yo'q edi (webda tugmalari bor):
// devonxona hujjatni ham, hisobotni ham qaytara olmasdi va hujjatni o'chira
// olmasdi; KADR esa safarni bekor qila olmasdi.

/** Devonxona hujjatni yaratuvchiga QAYTARADI — sabab MAJBURIY (backend min_length=1). */
export function returnLetter(id: number, reason: string): Promise<unknown> {
  return apiClient.post(LETTER_RETURN(id), { reason }).then((r) => r.data);
}

/** Devonxona safar HISOBOTINI qaytaradi — sabab MAJBURIY. */
export function returnReport(id: number, reason: string): Promise<unknown> {
  return apiClient.post(LETTER_RETURN_REPORT(id), { reason }).then((r) => r.data);
}

/** KADR safarni BEKOR qiladi — sabab IXTIYORIY (bo'sh izoh yuborilmaydi). */
export function cancelTrip(id: number, reason?: string | null): Promise<unknown> {
  const trimmed = (reason ?? '').trim();
  return apiClient.post(LETTER_CANCEL_TRIP(id), trimmed ? { reason: trimmed } : {}).then((r) => r.data);
}

/** Devonxona hujjatni ro'yxatdan O'CHIRADI (har bosqichda). */
export function deleteLetter(id: number): Promise<unknown> {
  return apiClient.delete(LETTER_DETAIL(id)).then((r) => r.data);
}

export function useReturnLetter(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (reason: string) => returnLetter(id, reason),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useReturnReport(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (reason: string) => returnReport(id, reason),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useCancelTrip(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (reason?: string | null) => cancelTrip(id, reason),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useDeleteLetter(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: () => deleteLetter(id),
    onSuccess: () => afterLetterDeleted(qc, id),
  });
}

/**
 * O'chirilgandan keyin: xatning o'z so'rovlari (tafsilot + safar harakati /
 * davomati) keshdan AVVAL olib tashlanadi, keyin ro'yxatlar yangilanadi.
 * `letterKeys.all` ni yangilash hali ochiq tafsilotni qayta so'rardi
 * (`GET /letters/{id}` → 404 → qizil «Topilmadi» toasti, QA 2026-10-05).
 */
export function afterLetterDeleted(qc: QueryClient, id: number): Promise<void> {
  return invalidateAfterDelete(
    qc,
    [letterKeys.detail(id), letterKeys.tripMovements(id), letterKeys.tripAttendance(id)],
    letterKeys.all,
  );
}


// ── Manual kelish/ketish leg ─────────────────────────────────────────────────
export type TripMovementType = 'departed' | 'arrived';
export interface TripMovementForm {
  event_type: TripMovementType;
  event_date: string;
  branch_id: number | null;
  note: string | null;
}

export function addTripMovement(id: number, form: TripMovementForm): Promise<unknown> {
  return apiClient.post(LETTER_TRIP_MOVEMENTS(id), form).then((r) => r.data);
}

export function useAddTripMovement(id: number) {
  const qc = useQueryClient();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: (form: TripMovementForm) => addTripMovement(id, form),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ── Safarni UZAYTIRISH ───────────────────────────────────────────────────────

/** KADR yangi QAYTISH sanasini so'raydi (izoh ixtiyoriy) → extension_review. */
export function extendTrip(id: number, arrivalDate: string, note?: string | null): Promise<unknown> {
  const body: Record<string, unknown> = { arrival_date: arrivalDate };
  const trimmed = (note ?? '').trim();
  if (trimmed) body.note = trimmed;
  return apiClient.post(LETTER_EXTEND_TRIP(id), body).then((r) => r.data);
}

/** Rahbariyat uzaytirishni tasdiqlaydi / rad etadi (tanasiz POST). */
export function decideExtension(id: number, approve: boolean): Promise<unknown> {
  const url = approve ? LETTER_APPROVE_EXTENSION(id) : LETTER_REJECT_EXTENSION(id);
  return apiClient.post(url).then((r) => r.data);
}

export function useExtendTrip(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (args: { arrivalDate: string; note?: string | null }) =>
      extendTrip(id, args.arrivalDate, args.note),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

export function useDecideExtension(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (approve: boolean) => decideExtension(id, approve),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}


// ── ASOS BUYRUQ (KADR) ───────────────────────────────────────────────────────
// Guvohnomadagi "Asos:" qatori. Ikkala maydon ham MAJBURIY (backend schemasi
// `basis_decree_number: str`, `basis_decree_date: date`).
export function setBasisDecree(id: number, numberValue: string, dateIso: string): Promise<unknown> {
  return apiClient
    .post(LETTER_BASIS_DECREE(id), {
      basis_decree_number: numberValue.trim(),
      basis_decree_date: dateIso,
    })
    .then((r) => r.data);
}

export function useSetBasisDecree(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // Bu mutatsiya XATONI O'ZI ko'rsatadi (chaqiruvchi o'z `toast.error`ini chiqaradi),
    // shuning uchun global toast o'chiriladi — aks holda foydalanuvchi
    // bitta xato uchun ikki xil toast ko'rardi.
    meta: { skipErrorToast: true },
    mutationFn: (args: { number: string; date: string }) =>
      setBasisDecree(id, args.number, args.date),
    onSuccess: () => invalidateAfterAction(qc, letterKeys.all),
  });
}

// ─── Safar uchun avtotransport so'rovi ───────────────────────────────────────
// Mobilда bu amal umuman yo'q edi: xodim mashina so'rashni FAQAT webdan
// qila olardi. Backend `set_trip_vehicle`: faqat safar egasi/yuboruvchisi,
// yakunlangan/bekor qilingan safarga bo'lmaydi.
export function setTripVehicle(id: number, needed: boolean, note?: string | null) {
  return apiClient
    .post(LETTER_TRIP_VEHICLE(id), { needed, ...(note ? { note } : {}) })
    .then((r) => r.data);
}

export function useSetTripVehicle(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { needed: boolean; note?: string | null }) =>
      setTripVehicle(id, input.needed, input.note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: letterKeys.all });
    },
  });
}
