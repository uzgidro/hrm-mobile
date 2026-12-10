// Pure helpers of the multi-doctor referral: the request body and the old-server fallback plan.
import type { ReferralTarget } from '../types';

export const MAX_REFERRAL_TARGETS = 10;

/** One picked row of the window: a doctor or a specialty, with an optional time (none = live queue). */
export type PickedTarget = { key: string; doctorId?: number; specialtyId?: number; at?: string | null; day?: string | null; duration?: number };

export const targetKey = (x: { doctorId?: number; specialtyId?: number }) => (x.doctorId ? `d${x.doctorId}` : `s${x.specialtyId ?? 0}`);

/** Body items of POST /appointments/{id}/referrals: no `scheduled_at` for a queued target. */
export function buildTargets(list: PickedTarget[]): ReferralTarget[] {
  return list.map((x) => ({
    ...(x.doctorId ? { doctor_staff_id: x.doctorId } : { specialty_id: x.specialtyId }),
    ...(x.at ? { scheduled_at: x.at } : x.day ? { day: x.day } : {}),
    ...(x.duration ? { duration_min: x.duration } : {}),
  }));
}

/** An older server has only the one-by-one /refer, which needs a time: split the targets in what can go and what cannot. */
export function planFallback(targets: ReferralTarget[]): { timed: ReferralTarget[]; queued: ReferralTarget[] } {
  return { timed: targets.filter((x) => !!x.scheduled_at), queued: targets.filter((x) => !x.scheduled_at) };
}

/** Body of the old /refer for one timed target. */
export function oldReferBody(x: ReferralTarget, note?: string) {
  return {
    ...(x.specialty_id ? { specialty_id: x.specialty_id } : {}),
    ...(x.doctor_staff_id ? { doctor_staff_id: x.doctor_staff_id } : {}),
    scheduled_at: x.scheduled_at!,
    duration_min: x.duration_min ?? 20,
    ...(note ? { referral_note: note } : {}),
  };
}

/** Texts of the answer: all sent / only the timed ones (old server) / nothing could be sent. */
export type ReferralOutcome = { sent: number; skipped: number; oldServer: boolean };
export const outcomeKind = (o: ReferralOutcome): 'ok' | 'partial' | 'none' => (!o.oldServer || o.skipped === 0 ? 'ok' : o.sent > 0 ? 'partial' : 'none');
