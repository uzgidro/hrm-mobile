// Reception desk: shapes and the rules copied from web v2 (MedicalReceptionPage) and the server.
import { classifyMedicalCode, normalizeMedicalCode } from './codes';
import type { Visit, VisitStatus } from './medicalExam';

export interface DeskPerson {
  id: number;
  legal_name?: string | null;
  photo_thumb_path?: string | null;
  branch_name?: string | null;
  department_name?: string | null;
  job_position_name?: string | null;
}

export interface PersonVisit {
  employee: DeskPerson;
  visit: Visit | null;
}

export interface TodayAnswer {
  items: PersonVisit[];
  total: number;
  page: number;
  size: number;
  counts: Partial<Record<VisitStatus, number>>;
}

export type CheckInBody = { qr: string } | { employee_id: number };

/** Still expected: not on a list yet, planned or missed. */
export const isExpected = (v: Visit | null | undefined): boolean => !v || v.status === 'planned' || v.status === 'no_show';

/** The button of a search row: a signed visit offers nothing, an arrived one only shows its sheet. */
export function searchAction(v: Visit | null | undefined): 'checkIn' | 'showSheet' | 'closed' {
  if (v?.status === 'finalized') return 'closed';
  return isExpected(v) ? 'checkIn' : 'showSheet';
}

/** A full employee code typed into the search box (hardware scanner) checks in directly. */
export const typedEmployeeCode = (term: string): string | null =>
  classifyMedicalCode(term) === 'employee' ? normalizeMedicalCode(term) : null;

export const personLine = (p: DeskPerson): string =>
  [p.branch_name, p.department_name, p.job_position_name].filter(Boolean).join(' · ');
