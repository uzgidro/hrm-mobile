// State of the arrival wizard and its translation into the `POST /arrivals` body (pure functions, the same
// rules as web v2 `simple/state.ts`).
import dayjs from 'dayjs';
import type { FamilyRelation, GuestLite, GuestType, SanRequest, StayFull } from '../../types';
import { DEFAULT_DOC_TYPE, DOC_TYPES, PHONE_RE, isDocumentValid, normalizeDocument, normalizePhoneInput, type DocType } from '../../utils/guests';
import type { Resolution } from '../../utils/guestsAudit';
import type { ArrivalBody, ArrivalMember, ArrivalOptions, OptionDoctor, OptionsParams, Prefill } from '../types';
import { newClientRef } from '../utils';
import { QUEUE } from '../../utils/apptWhen';
import { buildingName } from '../../utils/sanatorium';
import type { LastStay } from '../../types2';
import { defaultWithTreatment } from '../../utils/treatmentPrice';
import { sexOf, sexOfName } from '../../utils/sexOfName';
import { ofType, suggestRoom } from '../rooms';

export type StepKey = 'who' | 'room' | 'doctor' | 'meals' | 'review';

export interface WizMember {
  key: string;
  /** Existing guest, or null for a new person. */
  guest_id: number | null;
  /** Booking this person already has (opened from an existing stay). */
  stay_id?: number;
  full_name: string;
  birth_date: string;
  age?: number | null;
  gender: '' | 'm' | 'f';
  /** The sex was chosen by hand: the name never changes it again. */
  genderByHand?: boolean;
  passport: string;
  document_type: DocType;
  phone: string;
  organization_name: string;
  /** Decision after a 409 possible_duplicate / identity_mismatch: sent with this person on the next try. */
  pick_guest_id?: number;
  force_new?: boolean;
  confirm_identity?: boolean;
  relation: FamilyRelation | '';
  family_id?: number | null;
  is_child?: boolean;
  /** undefined = by age (the server decides); false = the person sleeps without an own bed. */
  needsBed?: boolean;
  /** Room of the booking (a family may be spread over several). */
  room_number?: string | null;
  /** Shown as a ready card instead of inputs (known guest, requester, booked guest). */
  locked: boolean;
}

export interface WizState {
  source: 'walkin' | 'request' | 'stay';
  requestId?: number;
  members: WizMember[];
  guestType: GuestType;
  /** Billed by the price with treatment; undefined = the guest type decides (see `wizTreatment`). */
  withTreatment?: boolean;
  contractNote: string;
  /** `family` links the party into one family, `group` does not (asked when 2+ people). */
  kind: 'family' | 'group';
  /** A booking as it was opened: only what differs from it is sent, so a family keeps its own rooms and dates. */
  base?: { start: string; end: string; guestType: GuestType; roomId: number | null; packageId: string; organizationId: string; doctorId: number | null; nurseId: string; withTreatment?: boolean };
  /** What members already had on file: cleared values are erased separately. */
  had?: { diet: boolean; dietNote: boolean; };
  start: string;
  end: string;
  /** undefined = take the suggestion, null = decide the room later. */
  roomId: number | null | undefined;
  /** Only rooms of this type are listed and suggested. */
  roomType?: string;
  /** undefined = follow the rule of the guest type. */
  wantDoctor: boolean | undefined;
  doctorId: number | undefined;
  /** Chosen time per person: undefined = suggestion, '' = no visit for this person. */
  examAt: Record<string, string | undefined>;
  nurseId: string | undefined;
  withMeals: boolean;
  /** Meals or diet were changed here: a booked family keeps each person's own diet otherwise. */
  mealsTouched: boolean;
  dietId: string | undefined;
  dietNote: string;
  /** Member key → what the person cannot eat or take. */
  allergies: Record<string, string>;
  /** Member key → the allergies on file as they were shown; without it the server only adds what is missing. */
  allergiesSeen: Record<string, string>;
  /** Member key → what bothers the person now / earlier illnesses. */
  complaint: Record<string, string>;
  conditions: Record<string, string>;
  /** Member key -> the illnesses on file exactly as shown; without it the server adds the text instead of replacing. */
  conditionsSeen: Record<string, string>;
  /** «Shunday joylashtirish» was pressed for this guest; `before` holds the values it replaced. */
  likeLast?: { guestId: number; before: Partial<WizState>; diet: { dietId: string | undefined; dietNote: string }; dietOff?: boolean };
  packageId: string;
  organizationId: string;
  note: string;
  payment: string;
  /** One per run of the wizard, the same on every retry: a lost answer cannot settle the guest twice. */
  clientRef: string;
  /** The booked period was already over, so the wizard starts from today. */
  renewed?: boolean;
}

/** Nights offered when nobody told us how long the guest stays. */
export const DEFAULT_NIGHTS = 10;
export const iso = (d: dayjs.Dayjs) => d.format('YYYY-MM-DD');
export const plusDays = (d: string, n: number) => iso(dayjs(d).add(n, 'day'));
export const nightsOf = (a: string, b: string) => (a && b ? Math.max(0, dayjs(b).diff(dayjs(a), 'day')) : 0);

/** The single rule for the first guest type: what the guest asked for, otherwise treatment. */
export const defaultGuestType = (t?: GuestType | null): GuestType => t ?? 'treatment';

const RELATION_SET = ['head', 'spouse', 'child', 'other'];
export const relationValue = (r?: string | null): FamilyRelation | '' => (r && RELATION_SET.includes(r) ? (r as FamilyRelation) : '');
const docOf = (d?: string | null): DocType => (DOC_TYPES.includes(d as DocType) ? (d as DocType) : DEFAULT_DOC_TYPE);
const genderOf = (g?: string | null): '' | 'm' | 'f' => (g === 'm' || g === 'f' ? g : '');

let seq = 0;
export const newMember = (patch: Partial<WizMember> = {}): WizMember => ({
  key: `m${++seq}`,
  guest_id: null,
  full_name: '',
  birth_date: '',
  gender: '',
  passport: '',
  document_type: DEFAULT_DOC_TYPE,
  phone: '',
  organization_name: '',
  relation: '',
  locked: false,
  ...patch,
});

/** The name typed by the receptionist; the sex follows it until somebody chooses it by hand. */
export const renamed = (m: WizMember, full_name: string): Partial<WizMember> => ({ full_name, ...(m.genderByHand ? {} : { gender: sexOfName(full_name) }) });

export function memberFromGuest(g: GuestLite, patch: Partial<WizMember> = {}): WizMember {
  return newMember({
    guest_id: g.id,
    full_name: g.full_name,
    birth_date: g.birth_date ?? '',
    age: g.age,
    gender: genderOf(g.gender),
    passport: g.passport ?? '',
    document_type: docOf(g.document_type),
    phone: g.phone ?? '',
    organization_name: g.organization_name ?? '',
    family_id: g.family_id ?? null,
    locked: true,
    ...patch,
  });
}

export const emptyState = (today: string): WizState => ({
  source: 'walkin',
  members: [newMember()],
  guestType: defaultGuestType(),
  contractNote: '',
  kind: 'family',
  start: today,
  end: plusDays(today, DEFAULT_NIGHTS),
  roomId: undefined,
  wantDoctor: undefined,
  doctorId: undefined,
  examAt: {},
  nurseId: undefined,
  withMeals: true,
  mealsTouched: false,
  dietId: undefined,
  dietNote: '',
  allergies: {},
  allergiesSeen: {},
  complaint: {},
  conditions: {},
  conditionsSeen: {},
  packageId: '',
  organizationId: '',
  note: '',
  payment: '',
  clientRef: newClientRef(),
});

/** A request or a booking opened in the wizard: everything the server already knows is filled in. */
export function stateFromPrefill(p: Prefill, today: string): WizState {
  const base = emptyState(today);
  const isStay = p.source === 'stay';
  // Someone who comes later than the request said settles from today; a booking keeps its own dates.
  // A booking whose whole period has passed is renewed from today for the same number of nights.
  const renewed = isStay && !!p.start && !!p.end && p.end <= today;
  const start = p.start && !renewed && (isStay || p.start > today) ? p.start : today;
  const end = p.end && p.end > start && p.end > today ? p.end : plusDays(start, renewed ? Math.max(1, nightsOf(p.start!, p.end!)) : DEFAULT_NIGHTS);
  const members = p.members.map((m) =>
    newMember({
      guest_id: m.guest_id ?? null,
      stay_id: m.stay_id ?? undefined,
      full_name: m.full_name,
      birth_date: m.birth_date ?? '',
      gender: genderOf(m.gender),
      passport: m.passport ?? '',
      document_type: docOf(m.document_type),
      phone: m.phone ?? '',
      organization_name: m.organization_name ?? '',
      relation: relationValue(m.relation),
      is_child: m.is_child,
      // A booking shows the bed it really has; a request is decided by age.
      needsBed: p.source === 'stay' ? m.needs_bed : undefined,
      room_number: m.room_number,
      locked: true,
    }),
  );
  const allergies: Record<string, string> = {};
  const complaint: Record<string, string> = {};
  const conditions: Record<string, string> = {};
  p.members.forEach((m, i) => {
    if (m.allergies) allergies[members[i].key] = m.allergies;
    if (m.complaint) complaint[members[i].key] = m.complaint;
    if (m.conditions) conditions[members[i].key] = m.conditions;
  });
  const diet = p.members.find((m) => m.diet_id || m.diet_note);
  return {
    ...base,
    source: p.source,
    requestId: p.request_id ?? undefined,
    guestType: defaultGuestType(p.guest_type),
    start,
    end,
    // A booking keeps its own rooms (see `derive`), a request starts from the wished one.
    renewed,
    roomId: isStay ? undefined : (p.room_id ?? undefined),
    doctorId: p.doctor_staff_id ?? undefined,
    wantDoctor: isStay && p.doctor_staff_id ? true : undefined,
    nurseId: p.nurse_staff_id ? String(p.nurse_staff_id) : undefined,
    withMeals: p.with_meals,
    dietId: diet?.diet_id ? String(diet.diet_id) : isStay && diet ? '' : undefined,
    dietNote: diet?.diet_note ?? '',
    allergies,
    allergiesSeen: { ...allergies },
    complaint,
    conditions,
    conditionsSeen: { ...conditions },
    packageId: p.package_id ? String(p.package_id) : '',
    // The server's guess at the free-text organization is preselected while nobody has chosen one (still editable).
    organizationId: p.organization_id ? String(p.organization_id) : p.organization_suggestion ? String(p.organization_suggestion.id) : '',
    note: p.note ?? '',
    members: members.length ? members : base.members,
    base:
      isStay && p.start && p.end && p.guest_type
        ? {
            start: p.start,
            end: p.end,
            guestType: p.guest_type,
            roomId: p.room_id,
            packageId: p.package_id ? String(p.package_id) : '',
            organizationId: p.organization_id ? String(p.organization_id) : '',
            doctorId: p.doctor_staff_id,
            nurseId: p.nurse_staff_id ? String(p.nurse_staff_id) : '',
            withTreatment: p.with_treatment,
          }
        : undefined,
    had: { diet: p.members.some((m) => m.diet_id), dietNote: p.members.some((m) => m.diet_note) },
  };
}

/**
 * «Muolaja bilan» as the wizard shows it: the receptionist's choice; else a booking keeps its own while its type is kept;
 * else the default of the guest type.
 */
export function wizTreatment(s: WizState): boolean {
  if (s.withTreatment !== undefined) return s.withTreatment;
  if (s.base && s.base.withTreatment !== undefined && s.guestType === s.base.guestType) return s.base.withTreatment;
  return defaultWithTreatment(s.guestType);
}

export function ageOf(m: WizMember, on: string): number | null {
  if (m.birth_date) return dayjs(on).diff(dayjs(m.birth_date), 'year');
  return m.age ?? null;
}
/** One rule everywhere: a child is someone whose age is not above the limit. */
export const isChild = (m: WizMember, on: string, limit: number) => {
  const a = ageOf(m, on);
  return a !== null ? a <= limit : m.is_child === true;
};

/** Does the person take a bed? An explicit choice wins, otherwise a baby (under `infant` years) takes none. */
export function needsBed(m: WizMember, on: string, infant: number): boolean {
  if (m.needsBed !== undefined) return m.needsBed;
  const a = ageOf(m, on);
  return !(infant > 0 && a !== null && a < infant);
}
/** People who need a bed (at least one: a party of babies still asks for a room). */
export const bedsOf = (members: WizMember[], on: string, infant: number) => Math.max(1, members.filter((m) => needsBed(m, on, infant)).length);

/** «Erkak va ayol»: grown-up people of both sexes who are not one family cannot share a room at all. */
export function partyParams(s: WizState, limit: number): Pick<OptionsParams, 'sexes' | 'guest_ids' | 'family'> {
  // A booking is known to the server with its people and their family.
  if (s.source === 'stay') return {};
  const grown = s.members.filter((m) => !isChild(m, s.start, limit));
  const card = (m: WizMember, i: number) => !!m.guest_id && !(s.source === 'request' && i === 0);
  const ids = s.members.flatMap((m, i) => (card(m, i) ? [m.guest_id!] : []));
  const sexes = grown.filter((m) => !card(m, s.members.indexOf(m))).map(sexOf).join('');
  return {
    ...(sexes ? { sexes: sexes.slice(0, 20) } : {}),
    ...(ids.length ? { guest_ids: ids.slice(0, 20).join(',') } : {}),
    ...(s.members.length > 1 && s.kind === 'group' ? { family: false as const } : {}),
  };
}
/** The party itself is the reason why no room suits it. */
export function mixedGroup(s: WizState, limit: number): boolean {
  if (s.source === 'stay' || s.kind !== 'group' || s.members.length < 2) return false;
  return new Set(s.members.filter((m) => !isChild(m, s.start, limit)).map(sexOf).filter(Boolean)).size > 1;
}

/** Relation shown until the receptionist picks one: first person = head, then by age. */
export function relationOf(m: WizMember, i: number, all: WizMember[], on: string, limit: number): FamilyRelation {
  if (m.relation) return m.relation;
  if (i === 0) return 'head';
  if (isChild(m, on, limit)) return 'child';
  const firstAdult = all.findIndex((x, k) => k > 0 && !isChild(x, on, limit));
  return firstAdult === i ? 'spouse' : 'other';
}

export interface MemberErrors {
  full_name?: string;
  birth_date?: string;
  passport?: string;
  phone?: string;
}
/** Messages are i18n keys of `san3.who`. Only the name and the birth date block the next step. */
export function memberErrors(m: WizMember): MemberErrors {
  if (m.locked) return {};
  const e: MemberErrors = {};
  // Only the name is required; without a birth date the age is unknown (an adult by default).
  if (m.full_name.trim().length < 3) e.full_name = 'nameShort';
  if (m.passport && !isDocumentValid(m.passport, m.document_type)) e.passport = 'passportBad';
  if (m.phone && !PHONE_RE.test(m.phone)) e.phone = 'phoneBad';
  return e;
}

export interface Derived {
  roomId: number | null;
  /** Booked people stay in the rooms they were booked into. */
  keepsRooms: boolean;
  /** The booked room is not free any more. */
  lostRoom: boolean;
  doctorNeeded: boolean;
  doctor: OptionDoctor | null;
  nurseId: string;
  dietId: string;
  /** key → ISO time for everyone who visits the doctor. */
  exams: Record<string, string>;
}

/** Fills everything the receptionist did not touch with the server's suggestions. */
export function derive(s: WizState, o: ArrivalOptions | undefined, limit: number): Derived {
  const doctorNeeded = s.wantDoctor ?? !!o?.exam_required;
  const doctor = doctorNeeded
    ? (o?.doctors.find((d) => d.staff_id === (s.doctorId ?? o.suggested_doctor_id)) ??
      o?.doctors.find((d) => d.staff_id === o.suggested_doctor_id) ??
      (s.wantDoctor ? o?.doctors[0] : undefined) ??
      null)
    : null;
  let roomId: number | null = null;
  const offer = suggestRoom(o, s.roomType, s.members.length);
  // Another type than the booked room was asked for and there is one: the booking moves there.
  const otherType = !!s.roomType && s.roomId === undefined && offer !== null && !(o?.rooms ?? []).some((r) => (r.own || r.id === s.base?.roomId) && ofType(r, s.roomType));
  const booked = !!s.base && !otherType && (s.roomId === undefined || (s.roomId !== null && s.roomId === s.base.roomId));
  const keepsRooms = booked && (o ? !!o.rooms_assigned : s.base!.roomId !== null);
  const lostRoom = booked && !!o && !keepsRooms && (s.base!.roomId !== null || s.members.some((m) => m.room_number));
  if (keepsRooms) roomId = s.base!.roomId;
  else if (s.roomId !== null) {
    const wanted = s.roomId === undefined ? undefined : o?.rooms.find((r) => r.id === s.roomId);
    if (s.roomId !== undefined && (!o || wanted?.fits)) roomId = s.roomId;
    else roomId = s.roomId === undefined ? offer : null;
  }
  const exams: Record<string, string> = {};
  if (doctor && !o?.has_exam) {
    const pool = [...(doctor.staff_id === o?.suggested_doctor_id && o?.suggested_exam_at ? [o.suggested_exam_at] : []), ...doctor.next_slots];
    const taken = new Set(Object.values(s.examAt).filter(Boolean) as string[]);
    for (const m of s.members) {
      const chosen = s.examAt[m.key];
      if (chosen === '') continue;
      if (chosen) {
        exams[m.key] = chosen;
        continue;
      }
      // A booking of someone who needs no visit must not get one by itself.
      if (s.source === 'stay' && !o?.exam_required) continue;
      if (isChild(m, s.start, limit)) continue; // children only when the receptionist asks for it
      const free = pool.find((x) => !taken.has(x));
      if (free) {
        exams[m.key] = free;
        taken.add(free);
      } else {
        // No free time left in the offered list: the visit goes to the doctor's live queue.
        exams[m.key] = QUEUE;
      }
    }
  }
  return {
    roomId,
    keepsRooms,
    lostRoom,
    doctorNeeded,
    doctor,
    exams,
    nurseId: s.nurseId ?? (doctorNeeded && o?.suggested_nurse_id ? String(o.suggested_nurse_id) : ''),
    dietId: s.dietId ?? (o?.default_diet_id ? String(o.default_diet_id) : ''),
  };
}

const n = (v: string) => (v ? Number(v) : null);
const str = (v: string) => v.trim() || null;

export interface BodyCtx {
  checkIn: boolean;
  childLimit: number;
  /** The diet section is on: diet types and allergies may be sent. */
  diet: boolean;
  documents: boolean;
  packages: boolean;
}

export function buildBody(s: WizState, d: Derived, ctx: BodyCtx): ArrivalBody {
  const many = s.members.length > 1;
  const members: ArrivalMember[] = s.members.map((m, i) => {
    const extra: ArrivalMember = {
      ...(many && s.source !== 'stay' ? { relation: relationOf(m, i, s.members, s.start, ctx.childLimit) } : {}),
      // A cleared text is sent as well: it was shown, so clearing it is a decision.
      ...(ctx.diet && s.allergies[m.key] !== undefined
        ? { allergies: s.allergies[m.key]!.trim(), ...(s.allergiesSeen[m.key] !== undefined ? { allergies_seen: s.allergiesSeen[m.key] } : {}) }
        : {}),
      // A cleared text is sent as well: it was shown, so clearing it is a decision. An untouched field is not sent.
      ...(s.complaint[m.key] !== undefined ? { complaint: s.complaint[m.key]!.trim() } : {}),
      ...(s.conditions[m.key] !== undefined
        ? { conditions: s.conditions[m.key]!.trim(), ...(s.conditionsSeen[m.key] !== undefined ? { conditions_seen: s.conditionsSeen[m.key] } : {}) }
        : {}),
      ...(m.needsBed === undefined ? {} : { needs_bed: m.needsBed }),
    };
    if (m.guest_id && !(s.source === 'request' && i === 0)) return { guest_id: m.guest_id, ...extra };
    return {
      full_name: m.full_name.trim(),
      birth_date: m.birth_date || null,
      passport: m.passport ? normalizeDocument(m.passport, m.document_type) : null,
      ...(m.passport ? { document_type: m.document_type } : {}),
      phone: m.phone || null,
      ...(m.pick_guest_id ? { guest_id: m.pick_guest_id } : {}),
      ...(m.force_new ? { force_new: true } : {}),
      ...(m.confirm_identity ? { confirm_identity: true } : {}),
      ...(m.gender ? { gender: m.gender } : {}),
      ...(m.organization_name.trim() ? { organization_name: m.organization_name.trim() } : {}),
      ...extra,
    };
  });
  // A queued visit carries no `at`: the server creates it without a time.
  const visits = d.doctor ? s.members.map((m, index) => ({ index, at: d.exams[m.key], doctor_staff_id: d.doctor!.staff_id })).filter((x) => !!x.at).map(({ at, ...x }) => (at === QUEUE ? x : { ...x, at })) : [];
  const diet = { ...(ctx.diet ? { diet_id: n(d.dietId) } : {}), diet_note: str(s.dietNote) };
  const doctorId = d.doctor?.staff_id ?? null;
  const body: ArrivalBody = {
    check_in: ctx.checkIn,
    note: str(s.note),
    client_ref: s.clientRef,
    ...(Number(s.payment) > 0 ? { payment: { amount: s.payment } } : {}),
  };
  const b = s.base;
  if (b) {
    // A booking keeps everything that is not sent.
    if (s.renewed || s.start !== b.start || s.end !== b.end) Object.assign(body, { start: s.start, end: s.end });
    if (s.guestType !== b.guestType) body.guest_type = s.guestType;
    // With a new type the server takes that type's default unless the flag is sent: send it whenever it may differ.
    if (s.guestType !== b.guestType || (b.withTreatment !== undefined && wizTreatment(s) !== b.withTreatment)) body.with_treatment = wizTreatment(s);
    if (d.roomId && d.roomId !== b.roomId) body.room_id = d.roomId;
    if (doctorId !== b.doctorId) body.doctor_staff_id = doctorId;
    if (d.nurseId !== b.nurseId) body.nurse_staff_id = n(d.nurseId);
    if (ctx.packages && s.packageId !== b.packageId) body.package_id = n(s.packageId);
    if (ctx.documents && s.organizationId !== b.organizationId) body.organization_id = n(s.organizationId);
    if (s.contractNote.trim()) body.contract_note = str(s.contractNote);
    if (s.mealsTouched) Object.assign(body, { with_meals: s.withMeals, ...(s.withMeals ? { diet } : {}) });
  } else {
    Object.assign(body, {
      start: s.start,
      end: s.end,
      guest_type: s.guestType,
      with_treatment: wizTreatment(s),
      room_id: d.roomId,
      doctor_staff_id: doctorId,
      nurse_staff_id: n(d.nurseId),
      ...(ctx.packages ? { package_id: n(s.packageId) } : {}),
      ...(ctx.documents ? { organization_id: n(s.organizationId) } : {}),
      contract_note: s.guestType === 'contract' ? str(s.contractNote) : null,
      with_meals: s.withMeals,
      ...(s.withMeals ? { diet } : {}),
    } satisfies Partial<ArrivalBody>);
  }
  if (visits.length) body.member_exams = visits;
  if (s.source === 'stay') {
    body.stay_ids = s.members.map((m) => m.stay_id!).filter(Boolean);
    // Echo of the booked guests: only needed to carry what a person told about their health.
    if (members.some((m) => m.allergies !== undefined || m.complaint !== undefined || m.conditions !== undefined)) body.members = members;
  } else {
    if (s.source === 'request') body.request_id = s.requestId;
    body.members = members;
    if (members.length > 1) body.kind = s.kind;
  }
  return body;
}

/** The state with the registrar's decision about person `index` (a 409 answer), so every later try carries it. */
export function applyResolution(s: WizState, index: number, r: Resolution): WizState {
  const m = s.members[index];
  if (!m) return s;
  const next: WizMember = { ...m, pick_guest_id: undefined, force_new: undefined, confirm_identity: undefined };
  if (r.type === 'pick') next.pick_guest_id = r.id;
  else if (r.type === 'new') next.force_new = true;
  else next.confirm_identity = true;
  return { ...s, members: s.members.map((x, i) => (i === index ? next : x)) };
}

/**
 * The arrival never erases the diet a person has, so a diet the receptionist removed is cleared on the stay afterwards.
 * Allergies need no such step: the server clears them itself when the text on file was shown (`allergiesSeen`).
 * Index = member, null = nothing to clear.
 */
export function clearedHealth(s: WizState, d: Derived, dietOn: boolean): (Record<string, null> | null)[] {
  return s.members.map(() => {
    const out: Record<string, null> = {};
    if (s.source === 'stay' && s.mealsTouched && s.withMeals) {
      if (dietOn && s.had?.diet && !d.dietId) out.diet_id = null;
      if (s.had?.dietNote && !s.dietNote.trim()) out.diet_note = null;
    }
    return Object.keys(out).length ? out : null;
  });
}

/** Which step fixes an error the server answered with. */
export function stepForError(code: string | null): StepKey | null {
  if (!code) return null;
  if (
    /^(room_|invalid_room|party_too_large|capacity)/.test(code) ||
    ['invalid_period', 'period_required', 'too_early', 'cannot_move_start_after_checkin', 'extend_first', 'package_not_allowed', 'period_shorter_than_package'].includes(code)
  )
    return 'room';
  if (/^(doctor_|invalid_doctor|invalid_nurse|invalid_specialty|invalid_exam)/.test(code) || ['outside_stay', 'in_the_past', 'slot_taken', 'slot_in_past'].includes(code)) return 'doctor';
  if (['invalid_diet'].includes(code)) return 'meals';
  if (/passport|member|guest|identity|family|birth|person/.test(code)) return 'who';
  return null;
}

// ── Answers without `prefill` (an in-between server): the same object built from the request / the stays ──
export const prefillFromRequest = (r: SanRequest): Prefill => ({
  source: 'request',
  request_id: r.id,
  stay_ids: [],
  group_key: null,
  start: r.referral_from,
  end: r.referral_to,
  guest_type: r.guest_type,
  party_size: r.party_size ?? null,
  room_id: r.preferred_room?.id ?? null,
  package_id: r.package_id ?? null,
  organization_id: null,
  with_meals: true,
  doctor_staff_id: null,
  nurse_staff_id: null,
  note: r.note,
  existing_guest_id: r.existing_guest_id ?? null,
  existing_guest_matches: r.existing_guest_matches ?? null,
  members: [
    {
      stay_id: null,
      guest_id: null,
      full_name: r.full_name,
      birth_date: r.birth_date,
      phone: r.phone ? normalizePhoneInput(r.phone) : null,
      passport: r.passport,
      document_type: r.document_type,
      organization_name: r.organization_name,
    },
  ],
  organization_suggestion: r.organization_suggestion ?? null,
});

export function prefillFromStays(stays: StayFull[]): Prefill | null {
  const f = stays[0];
  if (!f) return null;
  return {
    source: 'stay',
    request_id: null,
    stay_ids: stays.map((s) => s.id),
    group_key: f.group_key ?? null,
    start: f.planned_from,
    end: f.planned_to,
    guest_type: f.guest_type,
    party_size: stays.length,
    room_id: f.room?.id ?? null,
    package_id: f.package_id ?? null,
    organization_id: f.organization_id ?? null,
    with_meals: f.with_meals,
    doctor_staff_id: f.doctor?.id ?? null,
    nurse_staff_id: f.nurse?.id ?? null,
    note: f.note ?? null,
    members: stays.map((s) => ({
      stay_id: s.id,
      guest_id: s.guest?.id ?? null,
      full_name: s.guest?.full_name ?? '',
      birth_date: s.guest?.birth_date ?? null,
      phone: s.guest?.phone ?? null,
      diet_id: s.diet_id ?? null,
      diet_note: s.diet_note,
      needs_bed: s.needs_bed,
      room_id: s.room?.id ?? null,
      // Same shape as the server's room_number ("6-bino, 2"): numbers repeat across buildings.
      room_number: s.room ? (s.room.building ? `${buildingName(s.room.building)}, ${s.room.number}` : s.room.number) : null,
    })),
  };
}

/** What was typed in the search box of «Bugun» lands in the field it belongs to. */
export function typedPerson(text: string): Partial<WizMember> {
  const v = text.trim();
  if (/^[A-Za-z]{2}\d+$/.test(v)) return { passport: v.toUpperCase().slice(0, 9) };
  if (/^[+\d\s()-]+$/.test(v)) {
    const digits = v.replace(/\D/g, '');
    return digits.length >= 9 ? { phone: `+998${digits.slice(-9)}` } : {};
  }
  return v ? { full_name: v } : {};
}

/** The only steps that exist for this guest (the doctor step appears when it is needed or asked for). */
export function wizardSteps(s: WizState | null, o: ArrivalOptions | undefined, mealsOn: boolean): StepKey[] {
  const list: StepKey[] = ['who', 'room'];
  if (o?.exam_required || s?.wantDoctor !== undefined) list.push('doctor');
  if (mealsOn) list.push('meals');
  list.push('review');
  return list;
}

/** Where a freshly opened booking starts: complete → review, dates or room to decide → room, else the first step. */
export function startStep(s: WizState, o: ArrivalOptions | undefined): StepKey {
  if (s.source !== 'stay' || !o) return 'who';
  if (!s.renewed && o.rooms_assigned && (!o.exam_required || o.has_exam || o.suggested_doctor_id)) return 'review';
  if (s.renewed || !o.rooms_assigned) return 'room';
  return 'who';
}

/** Server warnings that make sense on the step being shown. */
export function stepWarnings(warnings: string[], step: StepKey, ctx: { start: string; today: string; housekeeping: boolean; doctorNeeded: boolean }): string[] {
  return warnings.filter((w) => {
    if (w === 'identity_mismatch' || w === 'duplicate_request' || w === 'guest_has_stay') return step === 'who' || step === 'review';
    if (w === 'start_in_past') return (step === 'room' || step === 'review') && ctx.start < ctx.today;
    if (w === 'no_ready_room') return step === 'room' && ctx.housekeeping;
    if (w === 'no_slot') return step === 'doctor' && ctx.doctorNeeded;
    return false; // the empty room and doctor lists explain themselves
  });
}

/** Body of `POST /quote` that estimates what the party pays. */
export const estimateBody = (s: WizState, d: Derived, limit: number) => ({
  start: s.start,
  end: s.end,
  room_id: d.roomId,
  package_id: s.packageId ? Number(s.packageId) : null,
  guest_type: s.guestType,
  with_treatment: wizTreatment(s),
  organization_id: s.organizationId ? Number(s.organizationId) : null,
  services: [],
  adults: s.members.filter((m) => !isChild(m, s.start, limit)).length,
  children: s.members.filter((m) => isChild(m, s.start, limit)).map((m) => ageOf(m, s.start) ?? 0),
});

/**
 * What «Shunday joylashtirish» fills in. Every field is named, so nothing of an earlier press or of another guest is
 * left behind. The room stays the wizard's own suggestion (the old one may be taken); the package is chosen again.
 */
const likeLastTime = (l: LastStay, start: string) =>
  ({
    guestType: l.guest_type,
    withTreatment: l.with_treatment === undefined || l.with_treatment === defaultWithTreatment(l.guest_type) ? undefined : l.with_treatment,
    end: plusDays(start, Math.max(1, l.nights)),
    examAt: {},
    withMeals: l.with_meals,
    mealsTouched: true,
    dietId: l.diet ? String(l.diet.id) : undefined,
    dietNote: l.diet_note ?? '',
    doctorId: l.doctor?.id,
    wantDoctor: l.doctor ? true : undefined,
    nurseId: l.nurse ? String(l.nurse.id) : undefined,
    packageId: '',
  }) satisfies Partial<WizState>;

/** Press of «Shunday joylashtirish»: the new values, and the old ones remembered for the case the guest is replaced. */
export function applyLastStay(s: WizState, last: LastStay, guestId: number): WizState {
  const next = likeLastTime(last, s.start);
  const before = Object.fromEntries((Object.keys(next) as (keyof typeof next)[]).map((k) => [k, s[k]])) as Partial<WizState>;
  // One person's diet must not go to the whole family.
  const many = s.members.length > 1;
  const family = many ? { dietId: undefined, dietNote: '' } : {};
  return { ...s, ...next, ...family, likeLast: { guestId, before, diet: { dietId: next.dietId, dietNote: next.dietNote }, dietOff: many } };
}

/** The same people as before keep the choices; another guest (or none) gets the old values back. */
export function withMembers(s: WizState, members: WizMember[]): Partial<WizState> {
  const l = s.likeLast;
  if (!l) return { members };
  if (!members.some((m) => m.guest_id === l.guestId)) {
    const end = l.before.end && l.before.end > s.start ? l.before.end : plusDays(s.start, DEFAULT_NIGHTS);
    return { members, ...l.before, end, likeLast: undefined };
  }
  // Adding a second person clears the applied diet, but only while it is still the applied one.
  const same = s.dietId === l.diet.dietId && s.dietNote === l.diet.dietNote;
  if (members.length > 1 && s.members.length === 1 && same) return { members, dietId: undefined, dietNote: '', likeLast: { ...l, dietOff: true } };
  // Alone again (the empty card was taken back) and nothing else chosen meanwhile: the diet returns.
  if (members.length === 1 && l.dietOff) return { members, ...(s.dietId === undefined && !s.dietNote ? l.diet : {}), likeLast: { ...l, dietOff: false } };
  return { members };
}
