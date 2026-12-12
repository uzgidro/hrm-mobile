import { useMemo } from 'react';
import { infiniteQueryOptions, queryOptions, useQuery, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { unwrapList } from '@/api/response';
import {
  WORK_LEAVES,
  NOTIFICATIONS_LIST,
  TURNSTILE_ATTENDANCE_EVENTS,
  TURNSTILE_ATTENDANCE_NORMALIZED,
  EMPLOYEES_BIRTHDAYS,
  DASHBOARD_QUIZ_TOP,
  TURNSTILE_DAY_BOARD,
  DASHBOARD_EMPLOYEES_BY_CATEGORY,
  DASHBOARD_EMPLOYEE_COUNT,
  DASHBOARD_AGE_STATS,
  DASHBOARD_NATIONALITY_STATS,
  DASHBOARD_JOB_POSITION_STATS,
  DASHBOARD_OVERDUE_TASKS,
} from '@/api/urls';
import type { DayBoard, EmployeesByCategory } from '../utils/attendanceBoard';
import { fetchAllAttendanceEvents, attendanceQueryKey, dayRosterQuery } from '@/utils/attendance';
import { leaveStatusGroup } from '@/utils/leaveStatus';
import { menuBadgesQuery } from '@/lib/menuBadges';
import type { AttendanceEvent, EmployeeAttendance, WorkLeave, Notification, EmployeeBirthday } from '@/types';

// Per-feature queryOptions factories for the home dashboard. The home tab is a
// COMPOSITE screen — it stitches together attendance, leaves, notifications,
// employees and birthdays — so this file only owns the four home-specific reads
// (the self schedule card, the two leave feeds and the notifications badge). The
// three heavy prefetches (employees roster / today's attendance / birthdays)
// reuse the SAME shared/feature keys the destination screens (team,
// attendance-detail, birthdays) read, so the warmed entries are shared instead
// of forked — see `prefetchHomeData`.

// The signed-in user's own month of turnstile events, powering the "Bugungi
// jadval" schedule card (the screen filters to today client-side).
//
// NOTE on the key: `['attendance', employeeId, monthKey]` is KEPT verbatim. This
// is the home tab's own self-attendance key — distinct from both the shared
// team-day key (`attendanceQueryKey` → `['team-attendance', …]`) and the
// employees feature's per-employee calendar key (`['employees','attendance', …]`).
// Nothing else reads this exact shape today, but the caller passes an explicit
// `from`/`to` range so the factory stays self-contained and testable.
export function homeAttendanceQuery(
  employeeId: number | undefined,
  monthKey: string,
  from: string,
  to: string,
) {
  return queryOptions({
    queryKey: ['attendance', employeeId, monthKey] as const,
    queryFn: () =>
      apiClient
        .get(TURNSTILE_ATTENDANCE_EVENTS, {
          params: { date_from: from, date_to: to, employee_id: employeeId },
        })
        .then((r) => unwrapList<AttendanceEvent>(r.data)),
    enabled: !!employeeId,
    staleTime: 2 * 60 * 1000,
  });
}

// My own tabel for a window — the day STATUS of «Oxirgi kunlar» (web v2
// useEmployeeBoard reads `attendance.calendar` of the normalized row; the raw
// events only give the times). QA 2026-10-05: an approved-leave day read
// «Kelmagan» on Home while the Davomat tab showed «Ruxsat». Strictly MY row
// (v2: `rows.find(r => r.id === employeeId)`, never `rows[0]`).
export function homeMyCalendarQuery(employeeId: number | undefined, from: string, to: string) {
  return queryOptions({
    queryKey: ['attendance', 'my-calendar', employeeId ?? null, from, to] as const,
    queryFn: () =>
      apiClient
        .get(TURNSTILE_ATTENDANCE_NORMALIZED, {
          params: { date_from: from, date_to: to, employee_id: employeeId, page: 1, size: 1 },
        })
        .then((r) => {
          const mine = unwrapList<EmployeeAttendance>(r.data).find((row) => row.id === employeeId);
          return (mine?.attendance?.calendar ?? {}) as Record<string, string>;
        }),
    enabled: !!employeeId,
    staleTime: 2 * 60 * 1000,
  });
}

// My own recent leave requests (non-supervisor branch). Keyed UNDER the
// `'work-leaves'` root that the leaves feature's `leaveKeys.all` produces, so a
// leave signed/rejected elsewhere (`invalidateQueries(['work-leaves'])`)
// prefix-matches and refreshes this home card. Preserves the original
// `.slice(0, 5)` cap. Cross-feature imports are disallowed by the features
// boundary rule, so we spell the root string directly rather than importing
// `leaveKeys`.
export function homeMyLeavesQuery(employeeId: number | undefined) {
  return queryOptions({
    queryKey: ['work-leaves', 'home', 'mine', employeeId ?? null] as const,
    queryFn: () =>
      apiClient
        .get(WORK_LEAVES, { params: { employee_id: employeeId, size: 5, slim: true } })
        .then((r) => unwrapList<WorkLeave>(r.data).slice(0, 5)),
    // Xodim kartasi yo'q akkaunt (admin, mehmon) — so'rov yo'q.
    enabled: !!employeeId,
    staleTime: 2 * 60 * 1000,
  });
}

// Leaves assigned to me to sign (supervisor branch). Same `'work-leaves'` root
// so sign/reject invalidations reach it. The incoming-queue BADGE no longer
// comes from this list (see `useShellBadges`), so the 60 s poll is gone: the
// rows on the home card refresh on sign/reject invalidation and pull-to-refresh.
export function homeAssignedLeavesQuery(employeeId: number | undefined) {
  return queryOptions({
    queryKey: ['work-leaves', 'home', 'assigned', employeeId ?? null] as const,
    queryFn: () =>
      apiClient
        .get(WORK_LEAVES, { params: { assigned_signer: true, size: 50, slim: true } })
        .then((r) => unwrapList<WorkLeave>(r.data)),
    staleTime: 30 * 1000,
  });
}

// The notifications feed powering the header bell badge. The key is KEPT as
// `['notifications', employeeId]`: the push service (`app/_layout.tsx` foreground
// receipt) and mark-read both call `invalidateQueries(['notifications'])`, which
// prefix-matches this. Changing the root would silently break the badge refresh.
export function homeNotificationsQuery(employeeId: number | undefined) {
  return queryOptions({
    queryKey: ['notifications', employeeId] as const,
    // ⚠️ `limit`: the home card draws THREE rows, and this endpoint is unbounded
    // (the largest account holds 2 083 notifications). The unread number no
    // longer comes from this list — see `useShellBadges`. No interval either:
    // the push receipt and mark-read invalidate `['notifications']` already.
    queryFn: () =>
      apiClient
        .get(NOTIFICATIONS_LIST, { params: { limit: 5 } })
        .then((r) => unwrapList<Notification>(r.data)),
    enabled: !!employeeId,
    staleTime: 30 * 1000,
  });
}

/**
 * The two rail/home badges — pending leaves to sign and unread notifications —
 * from ONE request, the menu-badges poll the app already makes.
 *
 * ⚠️ MEASURED 2026-09-11: the phone polled THREE endpoints every 60 s for
 * these numbers — the full notification list, `work-leaves?assigned_signer`
 * (50 rows, then counted in JS) and menu-badges. The server now counts both
 * (`leaves`, `unread_notifications`), so the first two polls are gone.
 *
 * Against an OLDER API the two fields are absent; only then do the old list
 * queries run, so the badges keep working through a staggered rollout.
 */
export function useShellBadges(employeeId: number | undefined, isSupervisor: boolean) {
  const { data: badges } = useQuery(menuBadgesQuery());
  const serverLeaves = badges?.leaves;
  const serverUnread = badges?.unread_notifications;

  const { data: assignedLeaves = [] } = useQuery({
    ...homeAssignedLeavesQuery(employeeId),
    enabled: !!employeeId && isSupervisor && serverLeaves === undefined,
  });
  const { data: notifications = [] } = useQuery({
    ...homeNotificationsQuery(employeeId),
    enabled: !!employeeId && serverUnread === undefined,
  });

  const pendingCount = useMemo(() => {
    if (!isSupervisor) return 0;
    if (serverLeaves !== undefined) return serverLeaves;
    return assignedLeaves.filter(
      (l) => leaveStatusGroup(l.status) === 'pending' && !l.signers?.some((s) => s.id === employeeId)
    ).length;
  }, [assignedLeaves, isSupervisor, employeeId, serverLeaves]);

  const unreadCount = useMemo(
    () => (serverUnread !== undefined ? serverUnread : notifications.filter((n) => !n.is_read).length),
    [notifications, serverUnread]
  );

  return { pendingCount, unreadCount };
}

// Today's turnstile events for the WHOLE branch, powering the roster in the
// Home attendance content block. REUSES the shared `attendanceQueryKey` +
// `fetchAllAttendanceEvents` helper (same ones `prefetchHomeData` below and
// the attendance feature's `dayAttendanceQuery` use) so the cache is shared,
// not forked — this is the identical factory shape as
// `src/features/attendance/api/queries.ts#dayAttendanceQuery`, just kept here
// so dashboard doesn't cross-import the attendance feature (see
// `src/features/README.md`).
export function homeTodayAttendanceQuery(dateKey: string, orgBranchId?: number) {
  return queryOptions({
    queryKey: attendanceQueryKey(dateKey, orgBranchId),
    queryFn: () => fetchAllAttendanceEvents(dateKey, orgBranchId),
    staleTime: 3 * 60 * 1000,
  });
}

// Warm the caches the OTHER screens read so navigating to team /
// attendance-detail / birthdays is instant. Each entry reuses the EXACT shared
// key + staleTime the destination screen uses (employeesListQuery,
// attendanceQueryKey, birthdayKeys.list shape) so nothing is forked — the
// prefetched entry is the one those screens consume.
export function prefetchHomeData(
  qc: QueryClient,
  orgBranchId: number | undefined,
  today: string,
  // `birthdays: false` — the person took that card off the home screen.
  { birthdays = true }: { birthdays?: boolean } = {},
) {
  // The roster itself (server statuses) — same key Home/Team/AttendanceDetail read.
  qc.prefetchQuery(dayRosterQuery(today, orgBranchId, false));
  qc.prefetchQuery({
    queryKey: attendanceQueryKey(today, orgBranchId),
    queryFn: () => fetchAllAttendanceEvents(today, orgBranchId),
    staleTime: 3 * 60 * 1000,
  });
  if (!birthdays) return;
  qc.prefetchQuery({
    // Same key shape as the birthdays feature's birthdayKeys.list(orgBranchId)
    // so the Team screen's birthday card reads this warmed entry instead of
    // refetching.
    queryKey: ['birthdays', 'list', orgBranchId ?? null],
    queryFn: () =>
      apiClient
        .get(EMPLOYEES_BIRTHDAYS, {
          params: orgBranchId ? { organization_branch_id: orgBranchId } : {},
        })
        .then((r) => r.data as EmployeeBirthday[]),
    staleTime: 60 * 60 * 1000,
  });
}

// ── v3 board so'rovlari (web v2 `useDashboard` / `useEmployeeStats` / `useOverdueSummary`) ──
// Hammasi `['dashboard', …]` ostida — pull-to-refresh `dashboardKeys.all` ni invalidatsiya qiladi.
export const dashboardKeys = {
  all: ['dashboard'] as const,
  day: (branchId: number | undefined, day: string) => ['dashboard', 'day-board', branchId ?? null, day] as const,
  feed: (branchId: number | undefined, day: string) => ['dashboard', 'day-feed', branchId ?? null, day] as const,
  categories: (branchId: number | undefined) => ['dashboard', 'categories', branchId ?? null] as const,
  composition: (branchId: number | undefined) => ['dashboard', 'composition', branchId ?? null] as const,
  overdue: (branchId: number | undefined) => ['dashboard', 'overdue', branchId ?? null] as const,
};

const branchParams = (branchId: number | undefined) => (branchId ? { organization_branch_id: branchId } : {});

/**
 * Kunlik taxta — v2: cross-branch voqealar lentaga kiradi. Telefonda lentadan 8 qator
 * chiziladi, hisoblagichlar `people` dan — shuning uchun `latest: 20` (to'liq kun emas).
 * Yangilash v2 kabi 300 s (web'da bu soketning zaxirasi; mobil trafikni tejaydi).
 */
export function boardDayQuery(branchId: number | undefined, day: string) {
  return queryOptions({
    queryKey: dashboardKeys.day(branchId, day),
    queryFn: () =>
      apiClient
        .get<DayBoard>(TURNSTILE_DAY_BOARD, {
          params: { ...branchParams(branchId), day, include_cross_branch: true, latest: 20 },
        })
        .then((r) => r.data),
    staleTime: 60 * 1000,
    refetchInterval: 300_000,
  });
}

/**
 * «Jonli tashrif» to'liq ekrani (2026-10-07): kunning BARCHA o'tishlari (`latest: -1`, web v2
 * LiveFeed bilan bir manba). Har hodisada o'tish surati (`photo_path`/`photo_thumb_path`) bor.
 * O'lchov (TEST, 1-filial 02.09): 485 hodisa ≈ 477 KB — faqat ekran ochilganda so'raladi.
 */
export function dayFeedQuery(branchId: number | undefined, day: string, live: boolean) {
  return queryOptions({
    queryKey: dashboardKeys.feed(branchId, day),
    queryFn: () =>
      apiClient
        .get<DayBoard>(TURNSTILE_DAY_BOARD, {
          params: { ...branchParams(branchId), day, include_cross_branch: true, latest: -1 },
        })
        .then((r) => r.data),
    staleTime: 30 * 1000,
    refetchInterval: live ? 60_000 : false,
  });
}

export function boardCategoriesQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: dashboardKeys.categories(branchId),
    queryFn: () =>
      apiClient
        .get<EmployeesByCategory>(DASHBOARD_EMPLOYEES_BY_CATEGORY, { params: branchParams(branchId) })
        .then((r) => r.data ?? {}),
    staleTime: 60 * 1000,
  });
}

export type Composition = {
  total: number;
  gender: { male: number; female: number; unknown: number };
  age: { key: string; value: number }[];
  /** key null — millati ko'rsatilmagan (nomi UI da tarjima qilinadi). */
  nationality: { key: string | null; value: number }[];
  positions: { label: string; count: number }[];
};

/**
 * «Xodimlar tarkibi» kartasi — v2 DemographicsPanel manbalari. To'rt so'rov
 * parallel; bittasi yiqilsa o'sha bo'lim bo'sh qoladi, karta butunlay emas.
 */
export function compositionQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: dashboardKeys.composition(branchId),
    queryFn: async (): Promise<Composition> => {
      const params = { params: branchParams(branchId) };
      const [count, age, nat, pos] = await Promise.allSettled([
        apiClient.get(DASHBOARD_EMPLOYEE_COUNT, params),
        apiClient.get(DASHBOARD_AGE_STATS, params),
        apiClient.get(DASHBOARD_NATIONALITY_STATS, params),
        apiClient.get(DASHBOARD_JOB_POSITION_STATS, params),
      ]);
      if ([count, age, nat, pos].every((r) => r.status === 'rejected')) throw (count as PromiseRejectedResult).reason;
      const val = <T,>(r: PromiseSettledResult<{ data: T }>): T | undefined =>
        r.status === 'fulfilled' ? r.value.data : undefined;
      const c = val<{ total_count?: number; gender_stats?: { male?: number; female?: number; unknown?: number } }>(count);
      const g = c?.gender_stats ?? {};
      const gender = { male: g.male ?? 0, female: g.female ?? 0, unknown: g.unknown ?? 0 };
      const ageStats = val<{ stats?: Record<string, number> }>(age)?.stats ?? {};
      const nats = val<{ nationality?: string | null; count: number }[]>(nat) ?? [];
      const posRows = val<{ job_position_name?: string | null; count: number }[]>(pos) ?? [];
      return {
        total: c?.total_count ?? gender.male + gender.female + gender.unknown,
        gender,
        age: Object.entries(ageStats)
          .map(([key, v]) => ({ key, value: Number(v) }))
          .filter((x) => x.value > 0)
          .sort((a, b) => b.value - a.value),
        nationality: nats
          .filter((n) => n.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 6)
          .map((n) => ({ key: n.nationality || null, value: n.count })),
        positions: posRows
          .filter((p) => p.count > 0)
          .sort((a, b) => b.count - a.count)
          .map((p) => ({ label: p.job_position_name ?? '—', count: p.count })),
      };
    },
    staleTime: 10 * 60 * 1000,
  });
}

export type OverdueSummary = { total?: number; by_department?: { department_name: string; count: number }[] };

export function overdueSummaryQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: dashboardKeys.overdue(branchId),
    queryFn: () =>
      apiClient.get<OverdueSummary>(DASHBOARD_OVERDUE_TASKS, { params: branchParams(branchId) }).then((r) => r.data),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}

/** Tug'ilgan kunlar — prefetchHomeData va birthdays feature bilan BIR XIL kalit (umumiy kesh). */
export function homeBirthdaysQuery(branchId: number | undefined) {
  return queryOptions({
    queryKey: ['birthdays', 'list', branchId ?? null] as const,
    queryFn: () =>
      apiClient
        .get(EMPLOYEES_BIRTHDAYS, { params: branchParams(branchId) })
        .then((r) => (Array.isArray(r.data) ? r.data : unwrapList<EmployeeBirthday>(r.data)) as EmployeeBirthday[]),
    staleTime: 60 * 60 * 1000,
  });
}

/* ── «Eng zukko xodimlar» (daily quiz) ───────────────────────────────── */

export interface QuizTopRow {
  rank: number;
  /** The AD display name the quiz sends. */
  full_name: string;
  department: string | null;
  score: number | null;
  max_score: number | null;
  percent: number;
  duration_s: number | null;
  /** The linked HR employee — null when the name fit no one for certain. */
  employee_id: number | null;
  legal_name: string | null;
  job_position_name: string | null;
  hr_department: string | null;
  photo_path: string | null;
  photo_thumb_path: string | null;
}

export interface QuizTop {
  /** false — this branch (or the person's own) has no quiz: the block is not drawn. */
  enabled: boolean;
  configured?: boolean;
  available?: boolean;
  stale?: boolean;
  date?: string | null;
  participants?: number;
  avg_percent?: number | null;
  /** Everyone who took the day's quiz; `items` is the page from `offset`. */
  total?: number;
  offset?: number;
  items: QuizTopRow[];
}

/** Rows per page of the quiz list (web v2 `QUIZ_PAGE_SIZE`). */
export const QUIZ_PAGE_SIZE = 20;

/**
 * Everyone who took the daily quiz on its latest day, a page of `QUIZ_PAGE_SIZE` at a
 * time (web v2 `useQuizTopPages`). `branchId` — the leader board's chosen branch;
 * omitted, the server goes by the person's own branch. The quiz runs in Gidro and BFD
 * only (`QUIZ_BRANCH_IDS`): elsewhere the first page answers enabled=false.
 */
export function homeQuizTopQuery(branchId: number | undefined, enabled = true) {
  return infiniteQueryOptions({
    queryKey: ['quiz-top-pages', branchId ?? 'mine'] as const,
    queryFn: ({ pageParam }) =>
      apiClient
        .get<QuizTop>(DASHBOARD_QUIZ_TOP, {
          params: { limit: QUIZ_PAGE_SIZE, offset: pageParam, ...(branchId ? { organization_branch_id: branchId } : {}) },
        })
        .then((r) => r.data),
    initialPageParam: 0,
    getNextPageParam: (last) => {
      // An empty or odd answer (no items) means no further page, never a crash.
      const got = last?.items?.length ?? 0;
      const next = (last?.offset ?? 0) + got;
      return last?.enabled && got > 0 && next < (last?.total ?? 0) ? next : undefined;
    },
    enabled,
    staleTime: 2 * 60 * 1000,
    refetchInterval: 3 * 60 * 1000,
    retry: false,
  });
}
