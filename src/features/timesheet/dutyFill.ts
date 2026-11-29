// Server month fill («Oyni to‘ldirish»): request body + response shape.
// The first call is always a preview (apply:false, nothing written); the second,
// with the same inputs, applies it.

export type FillMode = 'rotate' | 'copy_previous' | 'all_weekly';

/** "All shifts" in the shift selector — sent as `shift_index: null`. */
export const ALL_SHIFTS = -1;

export interface FillItem {
  date: string;
  employee_id: number;
  employee_name?: string | null;
  shift_name?: string | null;
  start?: string | null;
  end?: string | null;
  lunch_start?: string | null;
  lunch_end?: string | null;
}
export interface FillMemberLoad {
  employee_id: number;
  employee_name?: string | null;
  prev: number;
  current: number;
  next: number;
  blocked_days: number;
}
export interface FillSkipped {
  date: string;
  reason: 'has_duty' | 'no_candidate' | 'rules' | string;
  shift_name?: string | null;
}
export interface FillResult {
  items: FillItem[];
  skipped: FillSkipped[];
  blocked?: { date: string; employee_id: number; employee_name?: string | null; reason: string }[];
  members?: FillMemberLoad[];
  writable: number;
  written?: number;
}

export function buildFillMonthBody(month: string, mode: FillMode, shiftIndex: number, apply: boolean) {
  return {
    month,
    mode,
    shift_index: shiftIndex === ALL_SHIFTS ? null : shiftIndex,
    apply,
  };
}

/** Slots nobody may take under the group's rules (rest hours, monthly cap …). */
export function skippedByRules(r: FillResult): number {
  return r.skipped.filter((x) => x.reason === 'rules' || x.reason === 'no_candidate').length;
}

/** The starting mode and shift for a group: its own rule decides, several shifts are filled whole. */
export function fillDefaults(g: { rules?: { fill_mode?: string } | null; shifts?: unknown[] | null }) {
  return {
    mode: (g.rules?.fill_mode === 'all_weekly' ? 'all_weekly' : 'rotate') as FillMode,
    shift: (g.shifts?.length ?? 0) > 1 ? ALL_SHIFTS : 0,
  };
}
