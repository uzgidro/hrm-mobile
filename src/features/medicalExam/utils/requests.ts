// Branch medical-exam requests: types and the pure helpers the sheets and the card share.
import dayjs from 'dayjs';

export type RequestStatus = 'new' | 'accepted' | 'rejected' | 'cancelled';
export type RequestFilter = '' | 'new' | 'accepted' | 'rejected';

export interface ExamRequest {
  id: number;
  branch: { id: number; name: string | null };
  requested_by: string | null;
  employee_count: number;
  preferred_from: string | null;
  preferred_to: string | null;
  note: string | null;
  status: RequestStatus;
  campaign: { id: number; name: string } | null;
  scheduled_from: string | null;
  scheduled_to: string | null;
  /** "HH:MM" */
  scheduled_time: string | null;
  planned_count: number | null;
  answer_note: string | null;
  handled_by: string | null;
  handled_at: string | null;
  created_at: string;
  can_answer: boolean;
  can_cancel: boolean;
  /** Only in the accept answer: people already being examined, left where they were. */
  skipped?: number;
}

export interface RequestBranch {
  id: number;
  name: string;
  has_open_request: boolean;
  employee_count: number | null;
}

export interface RequestList {
  items: ExamRequest[];
  can_answer: boolean;
  branches: RequestBranch[];
}

export interface CreateRequestBody {
  organization_branch_id: number;
  preferred_from: string | null;
  preferred_to: string | null;
  note: string | null;
}

export interface AcceptRequestBody {
  date_from: string;
  date_to: string;
  start_time: string;
  campaign_id: number | null;
  note: string | null;
}

export interface ExamCampaign {
  id: number;
  name: string;
  status: 'draft' | 'open' | 'closed';
}

export const MAX_DAYS = 31;
export const DEFAULT_HOUR = '09:00';
export const MIN_REASON = 2;
export const MAX_REASON = 1000;

const ISO = 'YYYY-MM-DD';

/** "HH:MM" with a valid hour and minute. */
export const isValidHour = (s: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(s.trim());

/** Days in the inclusive range; 0 when the range is empty or inverted. */
export function dayCount(from: string | null, to: string | null): number {
  if (!from || !to || to < from) return 0;
  return dayjs(to).diff(dayjs(from), 'day') + 1;
}

/**
 * The days the people are spread over: Monday–Friday of the range, as the
 * server does (it also drops the work calendar's holidays). A range of only
 * weekend days is taken as it is — the desk chose it on purpose.
 */
export function workDayCount(from: string | null, to: string | null): number {
  const all = dayCount(from, to);
  if (!all || !from) return 0;
  let work = 0;
  for (let i = 0; i < all; i++) {
    const w = dayjs(from).add(i, 'day').day();
    if (w !== 0 && w !== 6) work++;
  }
  return work || all;
}

/** At most `ceil(people / days)` people a day. */
export const perDay = (people: number, days: number): number => (days > 0 ? Math.ceil(people / days) : 0);

/** First/last day suggested for accepting: the branch's wish when it is not past, else tomorrow. */
export function defaultAcceptDays(r: Pick<ExamRequest, 'preferred_from' | 'preferred_to'>, today = dayjs()): { from: string; to: string } {
  const todayIso = today.format(ISO);
  const from = r.preferred_from && r.preferred_from >= todayIso ? r.preferred_from : today.add(1, 'day').format(ISO);
  const to = r.preferred_to && r.preferred_to >= from ? r.preferred_to : from;
  return { from, to };
}

/** The campaigns the desk may pick: not closed ones. */
export const pickableCampaigns = (list: ExamCampaign[] | undefined): ExamCampaign[] => (list ?? []).filter((c) => c.status !== 'closed');

/** A branch can be asked for only while it has no open request. */
export const freeBranches = (branches: RequestBranch[]): RequestBranch[] => branches.filter((b) => !b.has_open_request);

/** `DD.MM.YYYY` or `DD.MM.YYYY — DD.MM.YYYY`; null when both ends are empty. */
export function spanText(from: string | null, to: string | null): string | null {
  if (!from && !to) return null;
  const f = (d: string) => dayjs(d).format('DD.MM.YYYY');
  if (from && to && from !== to) return `${f(from)} — ${f(to)}`;
  return f((from ?? to) as string);
}
