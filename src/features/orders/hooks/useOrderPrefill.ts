// New order: signers, familiarizer departments and the body template of the chosen
// category in this branch (web CreateOrderModal «category defaults»).
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isPrefilled, prefillValue, sameValue } from '@/lib/prefill';
import { orderCategoryDefaultsQuery, type OrderCategoryDefaults, type OrderTemplateValues } from '../api/queries';
import type { Approver } from '../components/ApproversEditor';

/** Placeholders the server can only fill when the form passes the values. */
const TEMPLATE_INPUT_RE = /\{\{?\s*(employee|position|department|start|end|days)\s*\}?\}/;

interface Auto {
  leadership?: number | null;
  approvers?: Approver[];
  departments?: number[];
  description?: string;
}

/** An approver row with nobody picked yet does not count as typed. */
const filled = (rows: Approver[]) => rows.filter((r) => r.employee_id);

export function useOrderPrefill(args: {
  enabled: boolean;
  categoryId: number | null;
  branchId: number | null | undefined;
  values: OrderTemplateValues;
  leadershipId: number | null;
  setLeadershipId: Dispatch<SetStateAction<number | null>>;
  approvers: Approver[];
  setApprovers: Dispatch<SetStateAction<Approver[]>>;
  departmentIds: number[];
  setDepartmentIds: Dispatch<SetStateAction<number[]>>;
  description: string;
  setDescription: Dispatch<SetStateAction<string>>;
}) {
  const { categoryId, leadershipId, approvers, departmentIds, description } = args;
  const [auto, setAuto] = useState<Auto>({});
  const [applied, setApplied] = useState<OrderCategoryDefaults | null>(null);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const on = args.enabled && !!categoryId && dismissed !== categoryId;
  const { data } = useQuery(orderCategoryDefaultsQuery(categoryId, args.branchId, args.values, on));
  const defaults = on && data && data.category_id === categoryId ? data : null;

  // Applied while rendering (React «adjust state when data changes»), once per answer.
  if (defaults && applied !== defaults) {
    setApplied(defaults);
    const leadership = prefillValue(leadershipId, auto.leadership, defaults.leadership_employee_ids[0] ?? null);
    const rows = prefillValue(
      filled(approvers),
      auto.approvers,
      defaults.approvers.map((a) => ({ employee_id: a.employee_id, can_edit_document: !!a.can_edit_document })),
    );
    const departments = prefillValue(departmentIds, auto.departments, defaults.familiarizer_department_ids);
    const text = prefillValue(description, auto.description, defaults.text ?? '');
    args.setLeadershipId(leadership.value);
    // Untouched only: otherwise a blank row the user just added would be dropped.
    if (!sameValue(rows.value, filled(approvers))) args.setApprovers(rows.value);
    args.setDepartmentIds(departments.value);
    args.setDescription(text.value);
    setAuto({ leadership: leadership.auto, approvers: rows.auto, departments: departments.auto, description: text.auto });
  }

  const prefilled =
    args.enabled &&
    (isPrefilled(leadershipId, auto.leadership) ||
      isPrefilled(filled(approvers), auto.approvers) ||
      isPrefilled(departmentIds, auto.departments) ||
      isPrefilled(description, auto.description));

  return {
    prefilled,
    autoDescription: auto.description,
    needsTemplateInputs: !!defaults?.text_template && TEMPLATE_INPUT_RE.test(defaults.text_template),
    /** Empty what is still pre-filled and leave this category alone until it is picked again. */
    clear() {
      if (isPrefilled(leadershipId, auto.leadership)) args.setLeadershipId(null);
      if (isPrefilled(filled(approvers), auto.approvers)) args.setApprovers([]);
      if (isPrefilled(departmentIds, auto.departments)) args.setDepartmentIds([]);
      if (isPrefilled(description, auto.description)) args.setDescription('');
      setAuto({});
      setDismissed(categoryId);
    },
    categoryPicked() {
      setDismissed(null);
      setApplied(null);
    },
  };
}
