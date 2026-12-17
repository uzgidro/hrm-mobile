// Shapes of the 2026-12-11 sanatorium round: calling from the queue, the doctor's own lists, card scans,
// menu copy, the returning guest and the weekly summary (see backend `schemas/sanatorium_doctor.py`).
import type { Appointment, GuestType, Procedure } from './types';

export type PhraseField = 'complaint' | 'diagnosis' | 'recommendation' | 'referral_note';
export const PHRASE_FIELDS: PhraseField[] = ['complaint', 'diagnosis', 'recommendation', 'referral_note'];

/** `POST /appointments/{id}/call` answer: the visit plus who was told. */
/** A guest who was not there in time: moved to a free time (`has_time`) or to the end of the line, or still to be asked about. */
export type LateGuest = { id: number; name: string; has_time: boolean; scheduled_at: string; late_from: string | null };
/** `absent`: called or expected earlier and not seen (a newer server). */
export type CallResult = Appointment & { guest_reached?: boolean; nurse_told?: boolean; absent?: LateGuest[] };
/** A guest of the treatment line who was sent further, and the answer of a call there. */
export type LateTreat = Omit<LateGuest, 'scheduled_at'> & { kind: 'course' | 'session'; scheduled_at: string | null };
export type TreatCall = { guest_reached?: boolean; nurse_told?: boolean; absent?: LateTreat[] };
/** The visit has begun; `moved` = those who should have been here before and are not. */
export type StartResult = Appointment & { moved?: LateGuest[] };

export type MyProcedure = { id: number; name: string; sessions_total: number; time_text: string | null; place: string | null; notes: string | null; /** Who carries it out; missing on an older server. */ specialty_id?: number | null; used_count: number };
export type MyProcedureBody = { name: string; sessions_total: number; time_text?: string | null; place?: string | null; notes?: string | null; specialty_id?: number | null };
export type MyPhrase = { id: number; field: PhraseField; text: string; used_count: number };

export type BulkItem = {
  preset_id?: number;
  name: string;
  sessions_total: number;
  start_date?: string;
  end_date?: string;
  time_text?: string;
  place?: string;
  notes?: string;
  remember?: boolean;
  /** Who carries it out: the specialty (its whole queue) and, when one is named, the specialist. */
  specialty_id?: number;
  doctor_staff_id?: number;
  /** A cabinet is chosen right after: the guest is not told «in the queue» first. */
  time_later?: boolean;
};

export type ScanSession = { id: number; starts_at: string; ends_at?: string; status: string; room?: { name?: string | null; label?: string | null } | null };
export type ScanItem = Procedure & { sessions_today?: ScanSession[]; done_today?: boolean };
export type CardScanResult = {
  stay_id: number;
  guest: { id: number; full_name: string; allergies?: string | null };
  room_number: string | null;
  items: ScanItem[];
};

export type LastStay = {
  from: string;
  to: string;
  nights: number;
  guest_type: GuestType;
  doctor: { id: number; full_name: string } | null;
  nurse: { id: number; full_name: string } | null;
  room: { id: number; label: string } | null;
  with_meals: boolean;
  diet: { id: number; code: string; name_uz: string; name_ru: string } | null;
  diet_note: string | null;
  with_treatment?: boolean;
};
export type LastStayResult = { count: number; last: LastStay | null };

export type WeekNumbers = { occupancy_percent: number | null; arrivals: number; departures: number; early_leaves: number; revenue: string | number; rating: number | null; ratings: number };
export type WeeklySummary = {
  from: string;
  to: string;
  finished: boolean;
  current: WeekNumbers;
  previous: WeekNumbers;
  change: { occupancy_percent: number | null; rating: number | null; arrivals: number | null; departures: number | null; revenue: number | null };
  debt_now: string | number;
};

// ── Medical history, conclusions (2026-12-11, part 2) ──
export type ConclusionResult = 'better' | 'same' | 'worse';
export const CONCLUSION_RESULTS: ConclusionResult[] = ['better', 'same', 'worse'];
export type Conclusion = { result: ConclusionResult; text: string; author?: string | null; at?: string | null; guest_visible?: boolean };
export type HistVisit = {
  id: number; specialty: string | null; doctor: string | null; scheduled_at: string; has_time?: boolean; status: string;
  complaint?: string | null; diagnosis?: string | null; recommendation?: string | null; referral_note?: string | null;
};
export type HistProcedure = Procedure & { prescribed_by?: string | null };
export type HistStay = {
  stay_id: number; from: string; to: string; status: string; guest_type: GuestType; complaint: string | null; doctor: string | null;
  visits: HistVisit[]; procedures: HistProcedure[]; conclusion: Conclusion | null;
};
export type MedicalHistory = { guest_id: number; full_name: string; conditions: string | null; allergies: string | null; stays: HistStay[] };

export type ConclusionRow = {
  stay_id: number; guest_id: number; full_name: string; from: string; to: string; status: string; guest_type: GuestType; room_number: string | null;
  doctor: string | null; complaint: string | null; conditions: string | null;
  visits: { specialty: string | null; doctor: string | null; diagnosis: string | null; recommendation: string | null }[];
  procedures: { name: string; sessions_done: number; sessions_total: number }[];
  rating: number | null; early_leave_reason: string | null; conclusion: Conclusion | null;
  /** Servers since 2026-12-17 open the conclusion to the guest; older ones do not send this. */
  guest_reads?: boolean;
};
export type ConclusionPage = { items: ConclusionRow[]; total: number; page: number; size: number };

/** One treatment of the reception's window with the optional place in the schedule. */
export type ScheduleWish = { room_id: number; preferred_time?: string; per_day: number };

// ── Assign a guest to a specialist (2026-12-14) ──
export type AssignBody = {
  stay_id: number;
  specialty_id: number;
  doctor_staff_id: number;
  start_date: string;
  end_date: string;
  time: string | null;
  duration_min: number;
  notes: string | null;
  day_times: Record<string, string>;
  skip_days: string[];
  allow_busy: boolean;
};
export type AssignConflict = { kind: 'appointment' | 'session' | 'guest'; guest_name: string | null; starts_at: string; ends_at: string; what: string | null };
export type AssignDay = { date: string; time: string | null; own_time: boolean; conflicts: AssignConflict[] };
export type AssignCheck = {
  count: number;
  busy: number;
  first_day: string;
  last_day: string;
  days: AssignDay[];
  outside: { date: string; reason: 'outside_stay' | 'in_the_past' }[];
};
export type AssignResult = { procedure: import('./types').Procedure; sessions: import('./api/sections2').ProcSession[] };
/** One row of the doctor's day: a timed session of a guest written to this doctor. */
/** Today's place in the line of treatments; the fields are missing on an older server. */
type InLine = { called_at?: string | null; late_from?: string | null; expected_at?: string | null; in_house?: boolean };
export type DoctorDaySession = import('./api/sections2').ProcSession & InLine & { guest: { id: number; full_name: string; phone?: string | null } };
/** A treatment without dated sessions. `done_today`, `in_house`, `room_number` are missing on an older server. */
export type DoctorDayCourse = import('./types').Procedure & { guest: import('./types').GuestLite; done_today?: boolean; room_number?: string | null; missed_today?: boolean; /** No hour today: in the queue. */ queued?: boolean } & InLine;
export type DoctorDay = {
  date: string;
  sessions: DoctorDaySession[];
  courses: DoctorDayCourse[];
  /** In the house and not served yet; `finished` = courses whose last session was given that day. */
  waiting?: number;
  finished?: number;
};

// ── Unfinished visits (2026-12-17) ──
export type VisitDraftText = { complaint: string | null; diagnosis: string | null; recommendation: string | null };
export type VisitDraft = { draft: VisitDraftText | null; at: string | null };
export type VisitDraftRow = Appointment & { draft_at?: string | null };
