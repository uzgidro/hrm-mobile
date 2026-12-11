// Shapes of the 2026-12-11 sanatorium round: calling from the queue, the doctor's own lists, card scans,
// menu copy, the returning guest and the weekly summary (see backend `schemas/sanatorium_doctor.py`).
import type { Appointment, GuestType, Procedure } from './types';

export type PhraseField = 'complaint' | 'diagnosis' | 'recommendation' | 'referral_note';
export const PHRASE_FIELDS: PhraseField[] = ['complaint', 'diagnosis', 'recommendation', 'referral_note'];

/** `POST /appointments/{id}/call` answer: the visit plus who was told. */
export type CallResult = Appointment & { guest_reached?: boolean; nurse_told?: boolean };

export type MyProcedure = { id: number; name: string; sessions_total: number; time_text: string | null; place: string | null; notes: string | null; used_count: number };
export type MyProcedureBody = { name: string; sessions_total: number; time_text?: string | null; place?: string | null; notes?: string | null };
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
