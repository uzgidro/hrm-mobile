// Head doctor: shapes and the action rules of web v2, checked against `services/medical_visit.py`.
import { isStationResolved, VISIT_STATUSES, type ExamCheckup, type Fitness, type Station, type Visit, type VisitStatus } from './medicalExam';
import type { DeskPerson } from './reception';
import type { CheckupFile } from '@/features/medical/utils/medical';

export const DISPENSARY_GROUPS = ['D1', 'D2', 'D3'] as const;
export type DispensaryGroup = (typeof DISPENSARY_GROUPS)[number];
export const HEALTH_INDEXES = ['excellent', 'good', 'poor'] as const;
export type HealthIndex = (typeof HEALTH_INDEXES)[number];

export const REASON_MIN = 2;
export const SKIP_REASON_MAX = 255;
export const RETURN_NOTE_MAX = 2000;
export const CONCLUSION_MAX = 8000;
export const INDEX_NOTE_MAX = 2000;

export interface HeadVisit extends Visit {
  completed_at?: string | null;
  finalized_at?: string | null;
  dispensary_group?: DispensaryGroup | null;
}

export interface HeadRow {
  employee: DeskPerson;
  visit: HeadVisit;
}

export interface HeadQueue {
  items: HeadRow[];
  total: number;
  page: number;
  size: number;
  counts: Partial<Record<VisitStatus, number>>;
}

export type HeadFilter = VisitStatus | 'all';
export const HEAD_FILTERS: HeadFilter[] = ['awaiting_head', 'in_progress', 'arrived', 'finalized', 'no_show', 'planned', 'all'];

export const filterCount = (counts: HeadQueue['counts'], f: HeadFilter): number =>
  f === 'all' ? VISIT_STATUSES.reduce((n, s) => n + (counts[s] ?? 0), 0) : counts[f] ?? 0;

export interface FinalizeBody {
  final_fitness: Fitness;
  final_conclusion?: string;
  dispensary_group?: DispensaryGroup;
  health_index?: HealthIndex;
  index_note?: string;
}

export function finalizeBody(f: {
  fitness: Fitness;
  conclusion: string;
  group: DispensaryGroup | null;
  index: HealthIndex | null;
  note: string;
}): FinalizeBody {
  return {
    final_fitness: f.fitness,
    ...(f.conclusion.trim() ? { final_conclusion: f.conclusion.trim() } : {}),
    ...(f.group ? { dispensary_group: f.group } : {}),
    ...(f.index ? { health_index: f.index } : {}),
    ...(f.index && f.note.trim() ? { index_note: f.note.trim() } : {}),
  };
}

const ACTIVE: VisitStatus[] = ['arrived', 'in_progress', 'awaiting_head'];

/** Stations the head may send the person back to. */
export const sendBackCandidates = (v: Visit): Station[] => (v.stations ?? []).filter(isStationResolved);

/** What the signed-in user may do with a visit; `canDecide` is `is_med_head`. */
export function headActions(v: Visit, canDecide: boolean) {
  const active = canDecide && ACTIVE.includes(v.status);
  return {
    finalize: canDecide && v.status === 'awaiting_head',
    reopen: canDecide && v.status === 'finalized',
    sendBack: active && sendBackCandidates(v).length > 0,
    skip: (s: Pick<Station, 'status'>) => active && !isStationResolved(s),
  };
}

export type HeadCheckup = ExamCheckup & { files?: CheckupFile[] };

/** Records behind this visit's route lines, and everything older. */
export function splitRecords(v: Visit, checkups: HeadCheckup[]): { current: HeadCheckup[]; older: HeadCheckup[] } {
  const ids = new Set((v.stations ?? []).map((s) => s.checkup_id).filter((x): x is number => x != null));
  return { current: checkups.filter((c) => ids.has(c.id)), older: checkups.filter((c) => !ids.has(c.id)) };
}
