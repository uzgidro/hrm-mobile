import { queryOptions } from '@tanstack/react-query';
import { pagedListOptions, cleanParams, type ListParams } from '@/lib/pagedList';
import { apiClient } from '@/api/client';
import { retryUnlessMissing } from '@/api/errors';
import { unwrapList } from '@/api/response';
import {
  ORDER_ACTS,
  ORDER_ACT_DETAIL,
  ORDER_ACT_CATEGORY_DEFAULTS,
  ORDER_ACT_CATEGORIES,
  DEPARTMENTS_LIST,
  EMPLOYEES_LIST,
  ORGANIZATION_BRANCH_LEADERS,
  ORDER_ACT_COMMENTS,
  ORDER_ACT_HISTORY,
  ORDER_ACT_NUMBER_AVAILABILITY,
} from '@/api/urls';
import { fetchAllEmployees } from '@/utils/employees';
import type {
  Employee, OrderAct, OrderActCategory, OrderActComment, OrderActHistoryEntry,
} from '@/types';

// Hierarchical query keys.
//
// `all` is deliberately `['order-acts']` (NOT a fresh namespace): the old tab
// and create-order screens invalidate/read `['order-acts']` directly, so
// keeping `all` equal to that string means those existing prefix invalidations
// still match every list AND any open detail. The list key is
// `['order-acts', orgBranchId]` — byte-for-byte the old tab key — so the tab's
// cache identity and refetchInterval are unchanged. The old detail lived under
// a separate `['order-detail', id]` tree; it now lives under `all` so a single
// `invalidateQueries({ queryKey: orderKeys.all })` from the decree workflow
// refreshes the list AND the open detail in one call.
export const orderKeys = {
  all: ['order-acts'] as const,
  list: (params?: OrdersListParams) =>
    [...orderKeys.all, 'list', params ? cleanParams(ordersListServerParams(params)) : null] as const,
  detail: (id: number) => [...orderKeys.all, 'detail', id] as const,
  comments: (id: number) => [...orderKeys.all, 'comments', id] as const,
  history: (id: number) => [...orderKeys.all, 'history', id] as const,
};

// Buyruq IZOHLARI — buyruqni ko'ra oladigan har kim yozadi, status o'zgarmaydi.
// Kelishuvchi "o'zgartirish so'radi" degan izohlar ham shu ro'yxatда (action).
export function orderCommentsQuery(id: number) {
  return queryOptions({
    queryKey: orderKeys.comments(id),
    queryFn: () =>
      // Massiv bo'lmagan javob (obyekt / {items}) bo'lsa ham massiv — izohlar bo'limi .map qiladi.
      apiClient.get(ORDER_ACT_COMMENTS(id)).then((r) => unwrapList<OrderActComment>(r.data)),
    enabled: !!id,
    // `refetchOnMount: 'always'` EMAS (avval shunday edi): planshet split-view da
    // har bir qator bosilganda `OrderDetailView` qayta montaj bo'ladi va bu 60s
    // global `staleTime` ni chetlab o'tib har safar so'rov yuborardi. Izohlar va
    // matn tarixi imzo zanjiriga KIRMAYDI, ya'ni bir necha soniyalik eskilik
    // hech nimani buzmaydi. Ekranda pull-to-refresh bor.
    staleTime: 30 * 1000,
  });
}

// Buyruq MATNI tahriri tarixi (kim, qachon, eski/yangi matn).
export function orderHistoryQuery(id: number) {
  return queryOptions({
    queryKey: orderKeys.history(id),
    queryFn: () =>
      apiClient.get<OrderActHistoryEntry[]>(ORDER_ACT_HISTORY(id)).then((r) => r.data ?? []),
    enabled: !!id,
    staleTime: 30 * 1000, // izohlar bilan bir xil sabab (yuqoriga qarang)
  });
}

// The list tab — server-paged (30 rows, infinite scroll), every filter a
// server param. See `ordersListServerParams`.
//
// FILIAL parametri ATAYLAB YUBORILMAYDI. Backend (`OrderActService._apply_visibility`)
// master-admin'дan tashqari HAMMANI baribir "menga tegishli buyruqlar" bilan
// cheklaydi — muallif / subyekt / kirituvchi / kelishuvchi / rahbar / tanishtiriladigan /
// bo'lim boshlig'i / o'z filiali devonxonasi. `organization_branch_id` esa bu
// ro'yxatni YANA filialga qisadi: boshqa filial buyrug'iga imzolovchi qilib
// belgilangan rahbar uni mobilда UMUMAN ko'rmasdi (webda bu holat uchun
// leadership tabi `organization_branch_id: null` yuboradi — buildOrdersListParams).
// Mobil'da filial tanlagichi yo'q, shu bois to'g'ri javob — filtrsiz so'rash.
export type OrdersTab = 'action' | 'mine' | 'all';

export interface OrdersListParams {
  tab: OrdersTab;
  /** `all` = no category filter; otherwise a category id. */
  categoryId?: number | 'all';
  /** `all` = no status filter; otherwise one backend status code. */
  status?: string;
  search?: string;
  employeeId?: number;
}

/**
 * • `action` → `action_required=true` (backend 2026-09-13, SQL twin of the
 *   yellow-row flag).
 * • `mine` → `employee_id=me` — the order's SUBJECT (web v1 "mine" parity).
 *   The old JS split also matched creator/submitter; the backend has
 *   `created_by_id` as a separate AND-ed filter, so an OR is not expressible —
 *   web sends `employee_id` only and we match it.
 */
export function ordersListServerParams(p: OrdersListParams): ListParams {
  return {
    action_required: p.tab === 'action' ? true : undefined,
    employee_id: p.tab === 'mine' ? p.employeeId : undefined,
    category_id: p.categoryId === 'all' ? undefined : p.categoryId,
    status: p.status,
    search: p.search?.trim() || undefined,
  };
}

export function ordersListQuery(params: OrdersListParams) {
  return pagedListOptions<OrderAct>({
    queryKey: orderKeys.list(params),
    url: ORDER_ACTS,
    params: ordersListServerParams(params),
    staleTime: 30 * 1000,
    refetchInterval: 60 * 1000,
  });
}

// All categories (both creator roles) — the list's category chips, keyed by id
// so the chip maps to the server's `category_id` filter.
export function allOrderCategoriesQuery() {
  return queryOptions({
    queryKey: ['order-act-categories', 'all'] as const,
    queryFn: () =>
      apiClient.get(ORDER_ACT_CATEGORIES).then((r) => unwrapList<OrderActCategory>(r.data)),
    staleTime: 5 * 60 * 1000,
  });
}

export function orderDetailQuery(id: number) {
  return queryOptions({
    queryKey: orderKeys.detail(id),
    queryFn: () => apiClient.get<OrderAct>(ORDER_ACT_DETAIL(id)).then((r) => r.data),
    enabled: !!id,
    // Decree state must reflect the server on every open — another signer in the
    // approval chain may have acted. Override the global staleTime.
    refetchOnMount: 'always',
    // 404 (o'chirilgan buyruq) qayta so'ralsa ham o'zgarmaydi.
    retry: retryUnlessMissing,
  });
}

// Live availability of a decree number inside a branch — used by the KADR
// number field of the create form WHILE IT IS BEING TYPED. Learning that a
// number is taken only after "Saqlash" is bad: by then the whole form is
// filled in. The final word still belongs to the backend (someone may take the
// number between this check and the write) — this is convenience, not a lock.
//
// `act_number` is sent as free TEXT: a decree number is not necessarily numeric
// ("125/2026-QQ"), and the backend compares it as a string.
interface OrderActNumberAvailability {
  available: boolean;
  suggested?: string | number | null;
}
export function orderActNumberAvailabilityQuery(
  branchId: number | undefined,
  actNumber: string,
  excludeId: number | null | undefined,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: ['order-act-number-availability', branchId, actNumber, excludeId ?? null] as const,
    enabled: enabled && branchId != null && actNumber.trim() !== '',
    queryFn: () =>
      apiClient
        .get<OrderActNumberAvailability>(ORDER_ACT_NUMBER_AVAILABILITY, {
          params: {
            organization_branch_id: branchId,
            act_number: actNumber,
            // Tahrirda buyruq O'Z raqamini band ko'rmasin (hozircha maydon faqat
            // yaratishда chiqadi, lekin endpoint parametri qo'llab-quvvatlanadi).
            ...(excludeId ? { exclude_id: excludeId } : {}),
          },
        })
        .then((r) => r.data),
    staleTime: 0,
  });
}

// ── Create-order dropdown queries ────────────────────────────────────────────
// These read-only lookups keep the old inline keys so they share the same cache
// entries as before the migration.

export function orderCategoriesQuery(creatorRole: 'hr' | 'employee') {
  return queryOptions({
    queryKey: ['order-act-categories', creatorRole] as const,
    queryFn: () =>
      apiClient
        .get<OrderActCategory[]>(ORDER_ACT_CATEGORIES, { params: { creator_role: creatorRole } })
        .then((r) => r.data),
    staleTime: 5 * 60 * 1000,
  });
}

// Buyruq KELISHUVCHILARI / xodimi / kirituvchisi — filialning BARCHA xodimlari
// (rol cheklovisiz). `sort_by_razryad` web `employeesPaginated` bilan bir xil:
// eng baland razryad tepada, shunda rahbar xodimlar ro'yxat boshida turadi.
export function orderEmployeesQuery(branchId?: number) {
  return queryOptions({
    queryKey: ['create-order-employees', branchId] as const,
    // `has_department: true` — bo'limi va lavozimi biriktirilmagan xizmat
    // hisoblari (test/monitoring) tanlagichda chiqmasin. O'lchandi (TEST,
    // 2026-08-26): 1-filialda 153 tadan 14 tasi lavozimsiz, 8 tasi bo'limsiz
    // edi va hammasi ro'yxatda ko'rinardi.
    queryFn: () => fetchAllEmployees(branchId, { has_department: true, sort_by_razryad: true }),
    staleTime: 5 * 60 * 1000,
  });
}

export function orderDepartmentsQuery(branchId?: number) {
  return queryOptions({
    queryKey: ['departments', branchId] as const,
    queryFn: () =>
      apiClient
        .get(DEPARTMENTS_LIST, { params: branchId ? { organization_branch_id: branchId } : {} })
        .then((r) => unwrapList<{ id: number; name: string }>(r.data)),
    staleTime: 5 * 60 * 1000,
  });
}

// Rahbariyat (leadership) — barcha buyruqlar uchun kerak (web bilan bir xil).
// 1) Filialga belgilangan rahbarlar bo'lsa — shular. 2) Aks holda: "raisi"
//    lavozimidagilar + ministr roli (maslahatchilar chiqarib tashlanadi).
export function orderLeadershipQuery(branchId?: number) {
  return queryOptions({
    queryKey: ['order-leadership', branchId] as const,
    enabled: !!branchId,
    queryFn: async () => {
      if (branchId) {
        const branchLeaders = await apiClient
          .get(ORGANIZATION_BRANCH_LEADERS(branchId))
          .then((r) =>
            (Array.isArray(r.data) ? r.data : [])
              // Only director/deputy count as rahbariyat — devonxona/buxgalter/yurist/
              // texnik yordam (akt) are branch leaders too but are NOT leadership.
              .filter((l: { employee?: Employee; leadership_role?: string }) =>
                l.employee && ['director', 'deputy'].includes(l.leadership_role ?? ''))
              .map((l: { employee?: Employee }) => l.employee)
              .filter(Boolean) as Employee[]
          )
          .catch(() => [] as Employee[]);
        if (branchLeaders.length) return branchLeaders;
      }
      const [raisiRes, ministrRes] = await Promise.all([
        apiClient
          .get(EMPLOYEES_LIST, {
            params: {
              job_position_name_search: 'raisi',
              size: 50,
              ...(branchId ? { organization_branch_id: branchId } : {}),
            },
          })
          .then((r) => unwrapList<Employee>(r.data)),
        apiClient
          .get(EMPLOYEES_LIST, { params: { multi_org_employee_role: 'ministr', size: 10 } })
          .then((r) => unwrapList<Employee>(r.data))
          .catch(() => [] as Employee[]),
      ]);
      const base = raisiRes.filter((e) => {
        const pos =
          (typeof e.job_position === 'object' ? e.job_position?.name : (e.job_position as unknown as string)) || '';
        return !pos.toLowerCase().includes('maslahatch');
      });
      const ids = new Set(base.map((e) => e.id));
      ministrRes.forEach((e) => {
        if (!ids.has(e.id)) base.push(e);
      });
      return base;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export interface OrderCategoryDefaults {
  category_id: number;
  leadership_employee_ids: number[];
  approvers: { employee_id: number; can_edit_document: boolean }[];
  familiarizer_department_ids: number[];
  text_template: string | null;
  /** The template rendered with the values passed; unknown ones stay as `{…}`. */
  text: string | null;
}

export interface OrderTemplateValues {
  employee_id?: number | null;
  start?: string | null;
  end?: string | null;
  act_date?: string | null;
}

export function orderCategoryDefaultsQuery(
  categoryId: number | null,
  branchId: number | null | undefined,
  values: OrderTemplateValues,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: ['order-category-defaults', categoryId, branchId ?? null, values] as const,
    enabled: enabled && !!categoryId,
    queryFn: () =>
      apiClient
        .get<OrderCategoryDefaults>(ORDER_ACT_CATEGORY_DEFAULTS(categoryId as number), {
          params: {
            organization_branch_id: branchId || undefined,
            employee_id: values.employee_id || undefined,
            start: values.start || undefined,
            end: values.end || undefined,
            act_date: values.act_date || undefined,
          },
        })
        .then((r) => r.data),
    staleTime: 30_000,
  });
}
