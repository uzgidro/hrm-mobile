// Shapes of the sanatorium staff API (see backend `schemas/sanatorium.py`). Everything the
// server may omit for a role (phone, passport, money, medical text) is optional.

export type SanRole = 'registrar' | 'kitchen' | 'room_keeper' | 'doctor' | 'nurse' | 'housekeeper' | 'manager';
export type GuestType = 'hotel' | 'rest' | 'treatment' | 'contract';
export type StayStatus = 'booked' | 'checked_in' | 'checked_out' | 'early_left' | 'cancelled';
export type RequestStatus = 'new' | 'accepted' | 'rejected';
export type ApptStatus = 'scheduled' | 'done' | 'cancelled' | 'missed';
export type ProcStatus = 'active' | 'done' | 'cancelled';
/** A configured meal key: the three built-in ones by default, more can be added in the settings. */
export type Meal = string;

export const GUEST_TYPES: GuestType[] = ['hotel', 'rest', 'treatment', 'contract'];
export const MEALS: Meal[] = ['breakfast', 'lunch', 'dinner'];

export type GuestLite = {
  id: number;
  full_name: string;
  phone?: string | null;
  age?: number | null;
  gender?: string | null;
  birth_date?: string | null;
  passport?: string | null;
  /** passport_uz (default) / id_card / foreign. */
  document_type?: 'passport_uz' | 'id_card' | 'foreign' | null;
  organization_name?: string | null;
  address?: string | null;
  note?: string | null;
  family_name?: string | null;
  login_code?: string | null;
  relation?: string | null;
  family_id?: number | null;
  family_relation?: string | null;
  employee_id?: number | null;
  employee_name?: string | null;
  allergies?: string | null;
  /** Registrar's guest list: what a departed guest still owes. */
  debt_left?: string | null;
  /** Registrar only: cabinet password set / Telegram linked / registration time. */
  has_password?: boolean;
  telegram_linked?: boolean;
  created_at?: string | null;
  /** Present in guest lists: the current or next stay (names only, no money). */
  active_stay?: GuestActiveStay | null;
};

export type GuestActiveStay = {
  id: number;
  status: StayStatus;
  planned_from: string;
  planned_to: string;
  room?: { id: number; number: string; building?: string | null } | null;
};

/** The doctor of a session written to a specialist (such a session has no cabinet). */
export type SessionDoctor = { id: number; full_name: string | null; specialty: string | null };

export type StaffLite = { id: number; full_name?: string | null; specialty?: string | null };

export type Stay = {
  id: number;
  guest: GuestLite | null;
  guest_type: GuestType;
  room: { id: number; number: string; building?: string | null; floor?: number | null } | null;
  planned_from: string;
  planned_to: string;
  nights: number;
  days_left: number | null;
  status: StayStatus;
  left_early: boolean;
  early_leave_date: string | null;
  checked_in_at: string | null;
  checked_out_at: string | null;
  with_meals: boolean;
  /** false = a baby sleeping with the parents: takes no bed of the room. */
  needs_bed?: boolean;
  diet_note: string | null;
  /** Diet section only. */
  diet_id?: number | null;
  /** Same value for the stays of one family / group (null for a single stay). */
  group_key?: string | null;
  doctor: StaffLite | null;
  nurse: StaffLite | null;
  /** Today's last status change that may still be taken back (single-stay answers only). */
  undo?: StayUndo | null;
};

export type StayUndoAction = 'check_in' | 'check_out' | 'early_leave' | 'cancel' | 'no_show';
export type StayUndo = {
  action: StayUndoAction;
  /** End of the day the change was made (local time). */
  until: string;
  /** People of the same action that come back together (a group no-show / early leave). */
  count: number;
};

export type Appointment = {
  id: number;
  stay_id: number;
  guest_id: number;
  specialty: string | null;
  specialty_kind: string | null;
  doctor: StaffLite | null;
  scheduled_at: string;
  /** false = a live-queue visit: `scheduled_at` carries only the day. A missing field (old server) = true. */
  has_time?: boolean;
  /** ISO time the doctor called the guest in; missing on an older server (= not shown). */
  called_at?: string | null;
  /** false = the guest is not settled yet (no call); missing = an older server (callable). */
  in_house?: boolean;
  /** Guests before this one in the live queue; null / missing = not in a line (or an older server). */
  queue_ahead?: number | null;
  /** Today only: about when the guest will go in (null = unknown, or the agreed time holds); missing on an older server. */
  expected_at?: string | null;
  /** The time the guest did not come at; the key is there on every server that knows late guests. */
  late_from?: string | null;
  /** The doctor has opened the visit today: the guest is inside. */
  started_at?: string | null;
  /** Who sent the guest to this visit (null for a first visit). */
  referred_by?: { appointment_id: number; doctor?: string | null; specialty?: string | null } | null;
  duration_min: number;
  status: ApptStatus;
  nurse_notified_at: string | null;
  finished_at: string | null;
  guest?: GuestLite | null;
  room_number?: string | null;
  referral_note?: string | null;
  /** start-exam only: true = an already open visit was returned instead of a new one. */
  existing?: boolean;
  complaint?: string | null;
  diagnosis?: string | null;
  recommendation?: string | null;
};

export type Procedure = {
  id: number;
  stay_id: number;
  guest_id: number;
  appointment_id: number | null;
  name: string;
  sessions_total: number;
  sessions_done: number;
  start_date: string | null;
  end_date: string | null;
  time_text: string | null;
  place: string | null;
  notes: string | null;
  status: ProcStatus;
  prescribed_by?: string | null;
  guest?: GuestLite | null;
  /** Set when the course was written to a specialist (not to a cabinet). */
  specialty_id?: number | null;
  doctor_staff_id?: number | null;
  doctor?: { id: number; full_name: string | null } | null;
  specialty?: string | null;
};

export type GuestEvent = {
  id: number;
  kind: string;
  title: string;
  details?: string | null;
  created_at: string | null;
  actor_name?: string | null;
};

export type GuestProfile = {
  guest: GuestLite;
  stays: StayFull[];
  appointments?: Appointment[];
  procedures?: Procedure[];
  events?: GuestEvent[];
  family_members?: GuestLite[];
};

export type MenuDietItem = { diet_id: number | null; dishes: string };
export type MealDef = { key: string; name_uz: string; name_ru: string | null; time: string };
export type MenuMeal = {
  meal: Meal;
  name_uz?: string;
  name_ru?: string | null;
  time?: string;
  dishes: string;
  /** Old single text for guests on any diet (same as the `diet_id: null` item). */
  diet_dishes: string | null;
  diet_items?: MenuDietItem[];
};
export type MenuDay = { date: string; meals: MenuMeal[] };
export type KitchenDay = {
  date: string;
  total: number;
  children: number;
  adults: number;
  diet: number;
  arrivals: number;
  checked_in: number;
  departures?: number;
  /** Per configured meal: arrival day counts from check-in time, departure day until check-out time. */
  meals?: { meal: Meal; name_uz: string; name_ru: string | null; time: string; total: number; children: number; adults: number; diet: number }[];
};
export type KitchenCounts = { start: string; days: KitchenDay[]; early_leaves?: { guest: GuestLite; date: string; planned_to: string }[] };
export type KitchenPerson = {
  stay_id: number;
  guest: { id: number; full_name: string };
  room: string | null;
  diet_note: string | null;
  status: StayStatus;
  is_child?: boolean;
  /** Diet section only. */
  diet_id?: number | null;
  diet_code?: string | null;
  allergies?: string | null;
  /** Keys of the meals this guest eats that day. */
  meals?: string[];
};

export type Dashboard = {
  roles: SanRole[];
  today: string;
  stats: Record<string, number | undefined>;
  occupancy_week?: { date: string; occupied: number }[];
  menu_today?: MenuMeal[];
  arrivals?: Stay[];
  departures?: Stay[];
  rooms_out_of_service?: unknown[];
  appointments_today?: Appointment[];
  kitchen_week?: KitchenDay[];
  /** Registrar / chairman only. */
  in_house_by_type?: Record<string, number>;
  recent_events?: DashboardEvent[];
};
export type DashboardEvent = {
  id: number;
  kind: string;
  title: string;
  details?: string | null;
  created_at: string | null;
  actor_name?: string | null;
  guest_id?: number | null;
  guest_name?: string | null;
};

export type RoomPhoto = { id: number; url: string; thumb_url: string; width: number; height: number; sort_order: number };

export type AvailabilityRoom = {
  photos?: RoomPhoto[];
  id: number;
  number: string;
  building?: string | null;
  floor?: number | null;
  capacity: number;
  out_of_service: boolean;
  out_of_service_note?: string | null;
  room_type?: string | null;
  is_active?: boolean;
  occupancy: number[];
  used_today: number;
  free_today: number;
  free_from: string | null;
  stays: { stay_id: number; guest: GuestLite; planned_from: string; planned_to: string; status: StayStatus }[];
};
export type Availability = { start: string; days: number; rooms: AvailabilityRoom[] };

export type SanRequest = {
  id: number;
  source: string;
  status: RequestStatus;
  full_name: string;
  birth_date: string | null;
  passport: string | null;
  document_type?: 'passport_uz' | 'id_card' | 'foreign' | null;
  phone: string | null;
  organization_name: string | null;
  /** Best existing organization for the free-text name (status `new` only). */
  organization_suggestion?: { id: number; name: string } | null;
  referral_from: string | null;
  referral_to: string | null;
  guest_type: GuestType | null;
  note: string | null;
  reject_reason: string | null;
  guest_id: number | null;
  /** How many people the guest declared, and the room they picked (a soft hold on its beds). */
  party_size?: number | null;
  package_id?: number | null;
  preferred_room?: { id: number; number: string; building?: string | null; room_type: string | null; capacity: number } | null;
  existing_guest_id?: number | null;
  /** false = the passport is registered under a different name / birth date. */
  existing_guest_matches?: boolean | null;
  /** Another request carries the same passport. */
  duplicate_passport?: boolean;
  created_at: string | null;
  /** When the registrar accepted / rejected it. */
  handled_at?: string | null;
};

export type Specialty = { id: number; name: string; kind: string; is_active: boolean; poi_id?: number | null };
export type StaffRow = { id: number; full_name?: string | null; specialty_id?: number | null; specialty?: string | null };
export type Credentials = { login_code: string; password: string; qr_code: string };
export type QrResolveResult = { guest: GuestLite; active_stay: Stay | null };

// ── Registrar-side shapes (settings, rooms, staff, families, bookings) ──
export type SpecialtyKind = 'doctor' | 'lab' | 'procedure';
export const SPECIALTY_KINDS: SpecialtyKind[] = ['doctor', 'lab', 'procedure'];
export type PriceMode = 'per_bed' | 'per_room';
export type PaymentStatus = 'unpaid' | 'partial' | 'paid';
export const PAYMENT_STATUSES: PaymentStatus[] = ['unpaid', 'partial', 'paid'];
export type FamilyRelation = 'head' | 'spouse' | 'child' | 'other';
export const RELATIONS: FamilyRelation[] = ['head', 'spouse', 'child', 'other'];

export type SanSettings = {
  contacts: string | null;
  addresses: string | null;
  work_hours: string | null;
  about: string | null;
  child_discount_percent: number;
  child_age_limit: number;
  /** A guest younger than this takes no own bed by default (0 = off). */
  infant_no_bed_age?: number;
  /** 0 = off; absent on an older server. */
  employee_discount_percent?: number;
  /** Visit / meal / check-in times (sanatorium simplification, S8); absent on an older server. */
  exam_hours?: string;
  exam_slot_min?: number;
  exam_weekend?: boolean;
  exam_types?: string[];
  meal_times?: { breakfast?: string; lunch?: string; dinner?: string };
  /** The configured meal list (default: breakfast, lunch, dinner). */
  meals?: MealDef[];
  checkin_time?: string;
  checkout_time?: string;
  /** The Monday-morning weekly summary message; absent on an older server. */
  weekly_digest?: boolean;
};

export type Room = {
  photos?: RoomPhoto[];
  id: number;
  number: string;
  building: string | null;
  floor: number | null;
  room_type: string | null;
  capacity: number;
  description: string | null;
  out_of_service: boolean;
  out_of_service_note: string | null;
  is_active: boolean;
  poi_id?: number | null;
  /** Without treatment. */
  price_per_day?: string;
  /** With treatment; null = the same as price_per_day. */
  price_per_day_treatment?: string | null;
  price_mode?: PriceMode;
};

export type StaffMember = {
  id: number;
  user_id: number;
  full_name: string;
  specialty_id: number | null;
  specialty: string | null;
  /** Every specialty of the doctor, the primary (`specialty_id`) first. */
  specialty_ids?: number[];
  /** Every specialty with its name (the list output). */
  specialties?: { id: number; name: string }[];
  cabinet: string | null;
  phone: string | null;
  is_active: boolean;
  is_registrar: boolean;
  is_kitchen: boolean;
  is_room_keeper: boolean;
  is_doctor: boolean;
  is_nurse: boolean;
  is_housekeeper?: boolean;
  is_manager?: boolean;
  poi_id?: number | null;
  is_external: boolean;
};
export type StaffCandidate = { user_id: number; full_name: string; kind: 'employee' | 'external'; already_staff: boolean };

export type Family = {
  id: number;
  name: string;
  note: string | null;
  members: (GuestLite & { relation?: string | null })[];
};

export type PriceDiscount = { kind: 'child' | 'employee' | 'manual'; percent: string; amount: string; reason: string | null };
export type PriceLines = { gross: string; total: string; discounts: PriceDiscount[] };

/** Money / notes the server adds to a stay for the registrar only. */
export type StayMoney = {
  contract_note?: string | null;
  early_leave_reason?: string | null;
  child_discount?: boolean;
  discount_percent?: number;
  /** Registrar view (`level=full`) of a newer server only. */
  manual_discount_percent?: string;
  discount_reason?: string | null;
  employee_discount_percent?: string;
  price_lines?: PriceLines;
  price_per_day?: string;
  total_amount?: string;
  paid_amount?: string;
  debt?: string;
  payment_status?: PaymentStatus;
  note?: string | null;
  family_id?: number | null;
  /** Sections: package, billed organization, paid services and the grand total. */
  package_id?: number | null;
  organization_id?: number | null;
  services_total?: string;
  grand_total?: string;
  diet_id?: number | null;
  /** Billed by the price with treatment; the contract price used, if any (newer server). */
  with_treatment?: boolean;
  contract_price?: ContractPrice | null;
};
/** The organization whose contract price a stay pays instead of the room price. */
export type ContractPrice = { organization_id: number; organization_name: string | null; price_per_day: string };
export type StayFull = Stay & StayMoney & { diet_note: string | null };

/** A free room offered to a guest / walk-in (`GET /sanatorium/public/rooms`). */
export type PublicRoom = {
  id: number;
  number: string;
  building: string | null;
  floor: number | null;
  room_type: string | null;
  capacity: number;
  free_beds: number;
  price_per_day: string;
  price_per_day_treatment?: string | null;
  /** The night price for the guest type asked for; the plain price without one. */
  price?: string | null;
  price_mode: PriceMode;
  description: string | null;
  photos: RoomPhoto[];
};

// ── Referral round 2026-12-10 ──
/** One doctor / specialty of a multi-referral. No `scheduled_at` = the doctor's live queue on `day` (default today). */
export type ReferralTarget = {
  doctor_staff_id?: number;
  specialty_id?: number;
  scheduled_at?: string;
  day?: string;
  duration_min?: number;
};
export type CareSession = { starts_at: string; ends_at?: string | null; status?: string; room?: { name?: string | null; label?: string | null } | null; doctor?: SessionDoctor | null };
export type CareVisit = Appointment & { place_uz?: string | null; place_ru?: string | null; place_en?: string | null; place?: string | null };
export type CareProcedure = Procedure & { sessions?: CareSession[] };
export type CareStep = {
  key: string;
  done: boolean;
  title_uz?: string; title_ru?: string; title_en?: string; title?: string;
  text_uz?: string; text_ru?: string; text_en?: string; text?: string;
  place_uz?: string | null; place_ru?: string | null; place_en?: string | null; place?: string | null;
  at?: string | null;
  person?: string | null;
};
/** GET /sanatorium/stays/{id}/care-path. */
export type CarePath = {
  stay_id: number;
  status: StayStatus;
  guest: GuestLite | null;
  room_number?: string | null;
  planned_from: string;
  planned_to: string;
  doctor: StaffLite | null;
  nurse: StaffLite | null;
  appointments: CareVisit[];
  procedures: CareProcedure[];
  totals: { visits: number; visits_done: number; visits_open: number; procedures: number; procedures_done: number; sessions: number; sessions_done: number };
  steps: CareStep[];
};
