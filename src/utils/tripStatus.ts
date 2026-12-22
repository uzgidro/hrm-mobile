import type { Letter, User } from '../types';
import { canActAsChancellery, canApproveTripForBranch, isBranchHr, isSiteMasterAdmin } from './roles';

// ─────────────────────────────────────────────────────────────────────────────
// Business-trip (xizmat safari) action helpers. Action gating (submit / approve)
// reads the server-computed letter.available_actions flags — the client does not
// re-derive trip rights (it does not know the branch trip_approver). See the
// backend _available_actions. This file stays self-contained (no import from
// letterStatus.ts) so the dependency arrow is strictly one-way.
// ─────────────────────────────────────────────────────────────────────────────

// The employee may send a trip draft into the flow. Purely the server flag —
// the backend already checked creator + draft + (NEW-flow attachment).
export function canSubmitTrip(l: Letter): boolean {
  return !!l.available_actions?.can_submit_trip;
}

// Leadership approvals. Each reads its OWN server flag; the backend already
// checked the trip_approver / deputy rights + the required status/flow. The
// statuses are mutually exclusive, so at most one is ever true on a letter.
//
// ⚠️ `canApproveTrip` OLIB TASHLANDI: backend `/approve-trip` marshrutini ham,
// `available_actions.can_approve_trip` bayrog'ini ham olib tashlagan (safar
// oqimi yagona). Bayroq hech qachon kelmagani uchun tugma chiqmasdi, chaqirilsa
// esa 404 bo'lardi.
/**
 * DEVONXONA ro'yxatga olgach RAHBAR tasdig'i (registered_pending_rahbar →
 * management_approved). Buning uchun backend available_actions bayrog'i
 * BERMAYDI, shu bois web bilan bir xil qoida mijozda takrorlanadi:
 * status + (xodim TANLAGAN rahbariyat imzolovchisi YOKI filial safar
 * tasdiqlovchisi YOKI master-admin).
 */
export function canApproveTripRegistration(
  l: Letter,
  user: User | null | undefined,
  employeeId?: number | null,
): boolean {
  // The server's own verdict wins when present (`_is_trip_approver`); the
  // derivation below matched neither direction — a chosen management signer
  // of another branch was hidden, a branch director who was not chosen was
  // offered the button and got 403 (measured on web, 2026-09-11).
  const flag = l.available_actions?.can_approve_trip_registration;
  if (typeof flag === 'boolean') return flag;
  if (l.letter_type !== 'business_trip' || l.status !== 'registered_pending_rahbar') return false;
  const isChosenManagement = (l.assigned_signers ?? []).some(
    (s) => s.signer_type === 'management'
      && employeeId != null
      && Number(s.employee_id ?? s.employee?.id) === Number(employeeId),
  );
  return isChosenManagement || canApproveTripForBranch(user, l.organization_branch_id);
}

export function canApproveReport(l: Letter): boolean {
  return !!l.available_actions?.can_approve_report;
}
export function canApproveGuvohnoma(l: Letter): boolean {
  return !!l.available_actions?.can_approve_guvohnoma;
}

// Reject a letter in the signing queue — an assigned signer, decided server-side.
// The flag is general (the backend returns it for any letter; it is false for
// application/explanatory, which use the agree/disagree flow), so in practice it
// is only true for a trip. Separate from canSignLetter so the reject button is
// not tied to the sign gate.
export function canRejectLetter(l: Letter): boolean {
  return !!l.available_actions?.can_reject;
}


// ── DEVONXONA / KADR amallari (web LetterDetailModal bilan 1:1) ──────────────

/**
 * Devonxona hujjatni QAYTARADI (sabab majburiy). Backend `return_letter`:
 * `_can_register` (filial devonxonasi) — ISTALGAN bosqichda, muhr/ro'yxat
 * bekor bo'ladi. Rad etilgan/bekor qilingan hujjatda ma'nosi yo'q.
 */
export function canReturnLetter(l: Letter, user?: User | null): boolean {
  if (['rejected', 'cancelled', 'draft'].includes(l.status ?? '')) return false;
  return isSiteMasterAdmin(user) || canActAsChancellery(user, l.organization_branch_id);
}

/**
 * Hujjatni O'CHIRISH — web `canDeleteRow` + devonxona qoidasi birlashtirilgan
 * (backend `delete_letter` bilan mos):
 *  • master-admin — har doim;
 *  • DEVONXONA — o'z filialining hujjatini HAR bosqichda (soft-delete);
 *  • MUALLIF — faqat boshlang'ich holatda: safar draft|pending|rejected;
 *    bildirgi/ariza ro'yxatga olinmagan VA hech kim kelishmagan bo'lsa.
 */
export function canDeleteLetter(l: Letter, user?: User | null, employeeId?: number | null): boolean {
  if (isSiteMasterAdmin(user)) return true;
  if (canActAsChancellery(user, l.organization_branch_id)) return true;
  const isAuthor = employeeId != null
    && (Number(l.creator_employee_id) === Number(employeeId)
      || Number(l.submitter_id) === Number(employeeId));
  if (!isAuthor) return false;
  const status = l.status ?? 'draft';
  if (l.letter_type === 'business_trip') {
    return ['draft', 'pending', 'rejected'].includes(status);
  }
  if (l.letter_type === 'application' || l.letter_type === 'explanatory') {
    if (status === 'registered') return false;
    // Kelishuvchilardan biri KELISHGAN bo'lsa — o'chirilmaydi (backend ham).
    const anyAgreed = (l.assigned_signers ?? []).some(
      (sg) => sg.signer_type === 'agreement' && sg.agreed === true,
    );
    return !anyAgreed;
  }
  return false;
}

/**
 * Devonxona safar HISOBOTINI qaytaradi — web `canReturnTripReport`:
 * xizmat safari + `report_submitted`.
 */
export function canReturnTripReport(l: Letter, user?: User | null): boolean {
  if (l.letter_type !== 'business_trip' || l.status !== 'report_submitted') return false;
  return isSiteMasterAdmin(user) || canActAsChancellery(user, l.organization_branch_id);
}

/**
 * KADR safarni BEKOR qiladi — web `canCancelTrip` + rol darvozasi:
 * yakunlanmagan har qanday bosqichda, KADR "Keldi" tasdig'idan OLDIN, va faqat
 * UY (kelib chiqqan) filial KADR'i (borish filiali HR'i emas).
 */
export function canCancelTrip(l: Letter, user?: User | null): boolean {
  // Server verdict first: it excludes `draft` (the endpoint answers 400
  // wrong_status there) — the client rule used to show the button on a draft.
  const flag = l.available_actions?.can_cancel_trip;
  if (typeof flag === 'boolean') return flag;
  if (l.letter_type !== 'business_trip') return false;
  if (l.is_trip_confirmed) return false;
  if (['draft', 'report_approved', 'cancelled'].includes(l.status ?? '')) return false;
  return isSiteMasterAdmin(user) || isBranchHr(user, l.organization_branch_id);
}


// ── Safarni UZAYTIRISH (KADR so'raydi, rahbariyat hal qiladi) ────────────────
// Web TripExtendDrawer + `canExtendTrip`. Mobilда oqim umuman yo'q edi: KADR
// muddatni uzaytira olmasdi va so'rov `extension_review`da qolib ketardi
// (rahbar uni telefondan tasdiqlay ham, rad eta ham olmasdi).

/** KADR faol safarni uzaytira oladimi (tasdiqlangan, hali qaytmagan). */
export function canExtendTrip(l: Letter, user?: User | null): boolean {
  const flag = l.available_actions?.can_extend_trip;
  if (typeof flag === 'boolean') return flag;
  if (l.letter_type !== 'business_trip') return false;
  if (l.status !== 'management_approved' || l.is_trip_confirmed) return false;
  return isSiteMasterAdmin(user) || isBranchHr(user, l.organization_branch_id);
}

/** Rahbariyat uzaytirish so'rovini hal qila oladimi (`extension_review`). */
export function canDecideExtension(l: Letter, user?: User | null, employeeId?: number | null): boolean {
  // Server flags first (`_can_approve_report` is the rule, not `isLeadership`).
  const a = l.available_actions;
  if (a && (typeof a.can_approve_extension === 'boolean' || typeof a.can_reject_extension === 'boolean')) {
    return !!a.can_approve_extension || !!a.can_reject_extension;
  }
  if (l.letter_type !== 'business_trip' || l.status !== 'extension_review') return false;
  const isChosenManagement = (l.assigned_signers ?? []).some(
    (sg) => sg.signer_type === 'management'
      && employeeId != null
      && Number(sg.employee_id ?? sg.employee?.id) === Number(employeeId),
  );
  return isChosenManagement || isSiteMasterAdmin(user)
    || canApproveTripForBranch(user, l.organization_branch_id);
}


/**
 * KADR asos buyruq raqami+sanasini kirita oladimi. Backend `set_basis_decree`:
 * FAQAT xizmat safari va FAQAT KADR (filialga bog'langan) — bosqich cheklovi
 * YO'Q, chunki buyruq raqami ko'pincha safar yakunlangach ma'lum bo'ladi.
 */
export function canSetBasisDecree(l: Letter, user?: User | null): boolean {
  // Server verdict first: `_is_trip_hr_scoped` includes the DESTINATION
  // branch HR, whom the home-branch-only rule below hides.
  const flag = l.available_actions?.can_set_basis_decree;
  if (typeof flag === 'boolean') return flag;
  if (l.letter_type !== 'business_trip') return false;
  return isSiteMasterAdmin(user) || isBranchHr(user, l.organization_branch_id);
}

/**
 * KADR tasdiqlangan safarning KELGAN SANASINI tuzatadi — server
 * `can_fix_return_date` (trip-scoped HR, confirmed or has an actual return
 * date; NO finalized check: the endpoint allows it after report approval too).
 */
export function canFixReturnDate(l: Letter, user?: User | null, tripBranchIds: number[] = []): boolean {
  const flag = l.available_actions?.can_fix_return_date;
  if (typeof flag === 'boolean') return flag;
  if (l.letter_type !== 'business_trip') return false;
  if (!l.is_trip_confirmed && !l.actual_return_date) return false;
  return isSiteMasterAdmin(user) || tripBranchIds.some((bid) => isBranchHr(user, bid));
}

/**
 * Add a kelish/ketish leg (web `canManageMovements`): master-admin, or the KADR of
 * the home or any destination branch; a finished trip is closed.
 */
export function canAddTripMovement(l: Letter, user?: User | null): boolean {
  if (l.letter_type !== 'business_trip') return false;
  if (['report_approved', 'rejected', 'cancelled'].includes(l.status ?? '')) return false;
  if (isSiteMasterAdmin(user)) return true;
  return [l.organization_branch_id, l.destination_branch_id, ...(l.destination_branches ?? []).map((b) => b?.id)]
    .some((bid) => isBranchHr(user, bid));
}
