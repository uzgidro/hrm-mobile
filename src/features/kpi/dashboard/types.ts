// Mirrors backend schemas/kpi_dashboard.py. Percents are numbers or null (not computable).

export interface MyTrendPoint {
  month: string;
  percent: number | null;
  status: 'N' | 'I' | 'D' | null;
  points_fact: number;
  points_plan: number;
  kpis: number;
  kpis_done: number;
}

export interface MyTaskRow {
  task_id: number;
  title: string;
  entry_id: number;
  indicator_name: string;
  status: 'draft' | 'submitted' | 'rejected';
  review_note: string | null;
  deadline: string | null;
}

export interface MyDashboard {
  employee_id: number;
  current_month: string;
  latest_sheet_month: string | null;
  trend: MyTrendPoint[];
  groups: { group_name: string | null; points_fact: number; points_plan: number; kpis: number; kpis_done: number }[];
  current_kpis: {
    entry_id: number;
    indicator_name: string;
    plan: number;
    fact: number;
    live_percent: number | null;
    status: string;
    direction: 'M' | 'L';
  }[];
  tasks_to_do: { total: number; items: MyTaskRow[] };
  tasks_in_review: { total: number; items: MyTaskRow[] };
  comparison: {
    month: string | null;
    my_percent: number | null;
    department_avg_percent: number | null;
    department_sheets: number;
    delta: number | null;
  } | null;
}

export interface RankedSheet {
  employee_id: number;
  employee_name: string;
  department_name: string | null;
  percent: number;
}

export interface ManagerDashboard {
  month: string;
  scope: {
    kind: 'manager' | 'supervisor' | 'stakeholder' | 'none';
    branch_ids: number[] | null;
    includes_subordinates: boolean;
    includes_stakeholder: boolean;
  };
  trend: { month: string; sheets: number; avg_percent: number | null; done_share: number | null; kpis: number; kpis_done: number }[];
  departments: {
    department_id: number | null;
    department_name: string | null;
    employees: number;
    sheets: number;
    avg_percent: number | null;
    kpis: number;
    kpis_done: number;
  }[];
  distribution: { below_50: number; from_50_to_75: number; from_75: number; no_result: number; total: number };
  missing_facts: {
    total: number;
    employees_total: number;
    top_employees: { employee_id: number; employee_name: string; department_name: string | null; missing: number }[];
  };
  pending_tasks: {
    total: number;
    items: { task_id: number; title: string; entry_id: number; employee_name: string; indicator_name: string; submitted_at: string }[];
  };
  top_bottom: { top: RankedSheet[]; bottom: RankedSheet[] };
  corporate: null | {
    year: number;
    quarter: number;
    label: string;
    indicators: { indicator_id: number; name: string; unit: string | null; plan: number | null; fact: number | null; percent: number | null; branches_done: number; branches_total: number }[];
  };
}
