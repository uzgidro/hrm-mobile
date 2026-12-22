import i18n from '../i18n';
import type { User, Employee } from '../types';
import { resolveEmployeeBranchId } from './branch';
import { weekendTabelSupported } from '@/lib/serverCaps';

// ─────────────────────────────────────────────────────────────────────────────
// Role resolution — mirrors the web's shared/utils/roleHelpers.js 1:1 so the
// mobile app shows exactly the same pages per user type as the web dashboard.
// All special roles are type === 'employee' with is_multi_org_user === true and
// a multi_org_employee_role ('hr' | 'kpp' | 'ministr' | 'deputy' | 'chancellery' | ...).
// ─────────────────────────────────────────────────────────────────────────────

// multi_org_employee_role may arrive as a string or an array depending on endpoint.
function primaryMultiOrgRoles(employee?: Employee | null): string[] {
  if (!employee?.is_multi_org_user) return [];
  const raw: any = employee?.multi_org_employee_role;
  if (Array.isArray(raw)) return raw.filter(Boolean);
  return raw ? [raw] : [];
}

/**
 * Every role the person holds (web v2 roles.ts 1:1). `is_kpi_admin` is a
 * SEPARATE boolean column, not a value inside multi_org_employee_role — it
 * stacks on top of whatever the primary role is (a plain employee can still be
 * a KPI admin), so it is appended after the primary roles.
 */
export function getMultiOrgRoles(employee?: Employee | null): string[] {
  const extra = employee?.is_kpi_admin ? ['kpi_admin'] : [];
  return [...primaryMultiOrgRoles(employee), ...extra];
}

export function getMultiOrgRole(user?: User | null): string | null {
  return getMultiOrgRoles(user?.employee)[0] || null;
}

export function hasMultiOrgRole(user: User | null | undefined, role: string): boolean {
  return getMultiOrgRoles(user?.employee).includes(role);
}

/**
 * Xodimga BEVOSITA rahbar biriktirilganmi (web roleHelpers.hasSupervisor 1:1).
 *
 * Ilgari ekranlar `!employee?.supervisor` deb faqat ICHMA-ICH kelgan obyektga
 * qarardi. `EmployeeRead` payloadi yengillashtirilib (N+1 auditi) rekursiv
 * `supervisor` obyekti olib tashlansa, `supervisor_id` qolgan bo'lsa ham HAR
 * BIR xodim "rahbar" bo'lib qolardi: Bosh sahifa "Mening so'rovlarim" o'rniga
 * "Kiruvchi so'rovlar"ni ko'rsatardi. Ikkala manbani ham tekshiramiz.
 */
export function hasSupervisor(user?: User | null): boolean {
  const emp = user?.employee;
  return !!(emp?.supervisor_id || emp?.supervisor?.id);
}

/** master-admin type OR employee with 'ministr' role */
export function isMasterAdmin(user?: User | null): boolean {
  return user?.type === 'master-admin' || getMultiOrgRole(user) === 'ministr';
}

/**
 * STRICTLY the master-admin account type — excludes ministr. Mirrors the web's
 * roleHelpers.js isSiteMasterAdmin: use it for rights the backend grants only
 * to type === 'master-admin' (e.g. KPI management/review override) — gating
 * those on isMasterAdmin would show ministr actions the backend then rejects.
 */
export function isSiteMasterAdmin(user?: User | null): boolean {
  return user?.type === 'master-admin';
}

/** regular employee (not multi-org) */
export function isEmployee(user?: User | null): boolean {
  return user?.type === 'employee' && !user?.employee?.is_multi_org_user;
}

export function isHR(user?: User | null): boolean {
  return hasMultiOrgRole(user, 'hr');
}

/** Verifix «Администратор КПЭ» — the stacked `is_kpi_admin` flag (web v2). */
export function isKpiAdmin(user?: User | null): boolean {
  return hasMultiOrgRole(user, 'kpi_admin');
}

/** May manage KPI catalogues, results and evaluation sheets (web v2 canManageKpi). */
export function canManageKpi(user?: User | null): boolean {
  return isMasterAdmin(user) || isHR(user) || isKpiAdmin(user);
}

/** Branches where the user is an HR branch-leader (leadership_role='hr'), from /me. */
function getHrBranchIds(user?: User | null): number[] {
  return user?.hr_branch_ids ?? [];
}

/**
 * Xodim TEGISHLI bo'lgan filiallar — backend `core/scoping.employee_branch_ids`
 * bilan 1:1: BO'LIM filiali + M2M biriktirmalari.
 *
 * ⚠️ Ilgari bu yerda FAQAT M2M (`organization_branches`) bor edi. Ko'p kadr
 * xodimining M2M ro'yxati BO'SH (ular filialga BO'LIM orqali tegishli), shu
 * sababli `isBranchHr` doim `false` qaytarardi va mobil o'sha kadrga
 * amallarni KO'RSATMASDI, backend esa ruxsat berardi. Jonli o'lchov
 * (TEST, 2026-08-26): `confirmed` buyruqda kadr uchun backend "qo'llash" ga
 * RUXSAT berdi, mobilда esa tugma umuman chiqmasdi.
 */
export function getAllowedBranchIds(user?: User | null): number[] {
  const emp = user?.employee;
  if (!emp) return [];
  const ids = new Set<number>();
  const deptBranch = emp.department?.organization_branch_id;
  if (deptBranch != null) ids.add(Number(deptBranch));
  if (emp.primary_organization_branch_id != null) {
    ids.add(Number(emp.primary_organization_branch_id));
  }
  for (const b of emp.organization_branches ?? []) {
    if (b?.id != null) ids.add(Number(b.id));
  }
  return [...ids];
}

/**
 * Every branch this person belongs to — HOME DEPARTMENT plus the multi-org list.
 *
 * ⚠️ The M2M list alone is not membership. The server resolves it as department
 * branch ∪ M2M (`core/scoping.employee_branch_ids`, and `letter.py._emp_in_branch`
 * checks the department first), and roughly half the directory has no M2M row at
 * all — their branch comes only from their department. Judging membership by the
 * M2M list hid the trip buttons from those KADR accounts while the API would have
 * accepted the write. The web had the same bug and fixed it the same way.
 */
export function employeeBranchIds(user?: User | null): number[] {
  const home = user?.employee?.department?.organization_branch_id;
  const ids = getAllowedBranchIds(user).map(Number);
  return home != null ? Array.from(new Set([Number(home), ...ids])) : ids;
}

/**
 * Branch-scoped HR check — mirrors the web roleHelpers.isBranchHr. True if the
 * user is an HR branch-leader of `branchId`, or a multi-org HR who belongs to it.
 * Use for rights the backend scopes to a specific branch (e.g. trip-movement
 * management) — a plain isHR would let an HR of one branch act on another's data.
 */
export function isBranchHr(user: User | null | undefined, branchId?: number | null): boolean {
  if (branchId == null) return false;
  if (getHrBranchIds(user).map(Number).includes(Number(branchId))) return true;
  return isHR(user) && employeeBranchIds(user).includes(Number(branchId));
}

/**
 * Backend `_can_crud_employees` / `_require_employee_crud`: HR and the site master-admin only
 * (not ministr, not `admin`). Also gates passwords, turnstile push and incoming transfers.
 */
export function canCrudEmployees(user?: User | null): boolean {
  return isSiteMasterAdmin(user) || isHR(user);
}

export function isDeputy(user?: User | null): boolean {
  return hasMultiOrgRole(user, 'deputy');
}

/** decree leadership signers: ministr OR deputy */
export function isLeadership(user?: User | null): boolean {
  return hasMultiOrgRole(user, 'ministr') || hasMultiOrgRole(user, 'deputy');
}

/** Tabel sozlamalarida shu filialga DIREKTOR qilib biriktirilgan filiallar. */
function getDirectorBranchIds(user?: User | null): number[] {
  return user?.director_branch_ids ?? [];
}

/** Tabel sozlamalarida shu filialga O'RINBOSAR qilib biriktirilgan filiallar. */
function getDeputyBranchIds(user?: User | null): number[] {
  return user?.deputy_branch_ids ?? [];
}

/**
 * ASOSIY filial (id=1) safarini tasdiqlaydigan rahbar — FAQAT "Boshqaruv raisi
 * o'rinbosari" lavozimidagi deputy ("Birinchi o'rinbosari" KIRMAYDI).
 * Web roleHelpers.isTripApprover bilan 1:1.
 */
export function isTripApprover(user?: User | null): boolean {
  if (!isDeputy(user)) return false;
  const jp = user?.employee?.job_position;
  const name = (typeof jp === 'object' ? jp?.name : (jp as unknown as string)) || '';
  const norm = name.toLowerCase().replace(/[’`ʼ]/g, "'").trim();
  return norm.includes("boshqaruv raisi o'rinbosari") && !norm.includes('birinchi');
}

/** Filialning biriktirilgan rahbari (direktor yoki o'rinbosar)mi. */
export function isBranchTripApprover(user: User | null | undefined, branchId?: number | null): boolean {
  if (branchId == null) return false;
  const bid = Number(branchId);
  return (
    getDirectorBranchIds(user).map(Number).includes(bid) ||
    getDeputyBranchIds(user).map(Number).includes(bid)
  );
}

/**
 * Berilgan filial safarini tasdiqlash huquqi (web canApproveTripForBranch):
 * asosiy filial (id=1) → qat'iy lavozim, boshqa filial → biriktirilgan rahbar.
 * Backend `_is_trip_approver` shu qoidani takrorlaydi — tugma ko'rinsa-yu
 * server rad etsa, foydalanuvchi 403 olardi.
 */
export function canApproveTripForBranch(user: User | null | undefined, branchId?: number | null): boolean {
  if (isSiteMasterAdmin(user)) return true;
  if (branchId == null || Number(branchId) === 1) return isTripApprover(user);
  return isBranchTripApprover(user, branchId);
}

export function isKPP(user?: User | null): boolean {
  return getMultiOrgRole(user) === 'kpp';
}

export function isChancellery(user?: User | null): boolean {
  const role = getMultiOrgRole(user);
  return role === 'chancellery' || role === 'kanselariya';
}

/** Branches where the user is a chancellery/devonxona branch-leader
 *  (leadership_role='chancellery'), from /me. */
export function getChancelleryBranchIds(user?: User | null): number[] {
  return user?.chancellery_branch_ids ?? [];
}

/** Is the user the assigned devonxona of `branchId` (a branch-leader devonxona)? */
export function isBranchDevonxona(user: User | null | undefined, branchId?: number | null): boolean {
  if (branchId == null) return false;
  return getChancelleryBranchIds(user).map(Number).includes(Number(branchId));
}

/** Devonxona in ANY sense — the multi-org 'chancellery'/'kanselariya' role OR a
 *  branch-leader devonxona (chancellery_branch_ids). Mirrors the web
 *  roleHelpers.isAnyChancellery: use this to switch the UI into the devonxona
 *  view; a plain isChancellery would hide devonxona actions from branch leaders. */
export function isAnyChancellery(user?: User | null): boolean {
  return isChancellery(user) || getChancelleryBranchIds(user).length > 0;
}

/** May the user act as devonxona ON a specific branch's record — the global
 *  'chancellery' role OR that branch's assigned devonxona. Mirrors the web
 *  roleHelpers.canActAsChancellery; every devonxona ACTION button checks this
 *  (OR'd with master-admin), so a devonxona of one branch cannot act on another. */
export function canActAsChancellery(user: User | null | undefined, branchId?: number | null): boolean {
  if (isBranchDevonxona(user, branchId)) return true;
  // Web v2: the GLOBAL role is branch-bound as well — the server accepts it only
  // when the document's branch is one of the person's own (department branch ∪
  // multi-org list). A wider client check just draws a button that answers 403.
  if (!isChancellery(user)) return false;
  if (branchId == null) return true;
  const own = new Set(employeeBranchIds(user));
  return own.size === 0 || own.has(Number(branchId));
}

/** true for Buxgalteriya (accounting) multi-org employees */
export function isAccounting(user?: User | null): boolean {
  return getMultiOrgRole(user) === 'accounting';
}

/**
 * true for "Kuzatuvchi" (dashboard) multi-org employees. On the web they are a
 * regular employee whose HOME page is an HR-style attendance dashboard (other
 * people's keldi-ketdi); no extra pages/export. That home dashboard is a web-
 * only surface not yet built on mobile — we mirror only the ROLE so page/tab
 * visibility (canAccessPage) treats them as employee-like. Mirrors the web's
 * roleHelpers.js isDashboardViewer (added web-side in b86dc9d).
 */
export function isDashboardViewer(user?: User | null): boolean {
  return getMultiOrgRole(user) === 'dashboard';
}

/**
 * Accounting (buxgalter) AND Kuzatuvchi (dashboard) get the WHOLE regular-
 * employee experience — the employee menu, personal pages, employee-scoped
 * rights. When gating a personal page or an employee-scope right, use this
 * instead of `isEmployee`: otherwise the multi-org flag would strip them of
 * employee features. Mirrors the web's roleHelpers.js `isEmployeeLike`
 * (accounting e83f0bb, dashboard b86dc9d). Branch-level accounting and the
 * web-only home surfaces (accountant's Davomat list, Kuzatuvchi's HR dashboard)
 * are intentionally NOT mirrored yet — those don't exist on mobile.
 */
export function isEmployeeLike(user?: User | null): boolean {
  return isEmployee(user) || isAccounting(user) || isDashboardViewer(user) || isNazoratchi(user);
}

/**
 * NAZORATCHI — the supervisory role (web v2 roles.ts). Without it the account
 * could not be classified: not employee-like, so stripped of its personal pages.
 */
export function isNazoratchi(user?: User | null): boolean {
  return getMultiOrgRole(user) === 'nazoratchi';
}

/** A monitoring post operator — the role arrives under either name (web v2). */
export function isMonitoringOperator(user?: User | null): boolean {
  const role = getMultiOrgRole(user);
  return role === 'monitoring' || role === 'monitoring_operator';
}

/** An `admin` account — a branch's system administrator, with no employee card. */
export function isBranchAdmin(user?: User | null): boolean {
  return String(user?.type) === 'admin';
}

/**
 * Ijro apparati (bosh filial) kadri — web v2 `isExecutiveHR` 1:1. Server hukmi (`/me.is_executive_hr`,
 * yozish darvozalari ishlatadigan predikat) ustun; bayroqsiz eski `/me` uchun — kadr bosh filialga
 * tegishlimi (`employeeBranchIds`, M2M emas).
 */
function isExecutiveHR(user: User | null | undefined, execBranchId: number | null): boolean {
  if (typeof user?.is_executive_hr === 'boolean') return user.is_executive_hr;
  if (!isHR(user) || execBranchId == null) return false;
  return employeeBranchIds(user).map(Number).includes(Number(execBranchId));
}

/** «Barcha filiallar» doirasiga o'ta oladimi — web v2 `canSwitchBranchScope` 1:1. */
export function canSwitchBranchScope(user: User | null | undefined, execBranchId: number | null): boolean {
  return isMasterAdmin(user) || isDeputy(user) || isExecutiveHR(user, execBranchId);
}

/**
 * BITTA filialning sozlamalari, blanki, shtampi va rahbarlar ro'yxatini kim o'zgartiradi — web v2
 * `canAdministerBranch` 1:1 (server `assert_branch_admin`): master-admin / admin / ijro apparati kadri —
 * har filial; filial kadri — o'z filial(lar)i; filialning ro'yxatdagi rahbari — o'sha filial.
 * `leadersOnly` (rahbarlar ro'yxatining o'zi) — global rollardan tashqari faqat direktor / AKT rahbari
 * (server `admin_roles_only`). Ministr — yo'q: server bu yerda uni rad etadi (`isSiteMasterAdmin`).
 */
export function canAdministerBranch(
  user: User | null | undefined,
  branchId: number | null | undefined,
  opts: { leadersOnly?: boolean; execBranchId?: number | null } = {},
): boolean {
  if (branchId == null) return false;
  const bid = Number(branchId);
  if (isSiteMasterAdmin(user) || isBranchAdmin(user) || isExecutiveHR(user, opts.execBranchId ?? null)) return true;
  if (isHR(user) && employeeBranchIds(user).map(Number).includes(bid)) return true;
  const buckets = opts.leadersOnly
    ? [user?.director_branch_ids, user?.akt_branch_ids]
    : [
        user?.director_branch_ids,
        user?.akt_branch_ids,
        user?.hr_branch_ids,
        user?.deputy_branch_ids,
        user?.accounting_branch_ids,
        user?.legal_branch_ids,
        user?.chancellery_branch_ids,
        user?.nurse_branch_ids,
        user?.transport_branch_ids,
        user?.transport_approver_branch_ids,
      ];
  return buckets.some((ids) => (ids ?? []).map(Number).includes(bid));
}

/** Buyruq turlarini yozishi mumkinmi — web v2 `auth/canManage.ts` `canManageOrderTypes` 1:1. */
export function canManageOrderTypes(user?: User | null): boolean {
  return isSiteMasterAdmin(user) || isBranchAdmin(user) || isHR(user) || isMinister(user);
}

/**
 * Tashkiliy tuzilmani boshqarish (bo'limlar, lavozimlar, sxema) — web v2
 * `auth/canManage.ts` `canManageStructure` 1:1 (backend `org_structure_scope`).
 */
export function canManageStructure(user?: User | null): boolean {
  return isSiteMasterAdmin(user) || isBranchAdmin(user) || isHR(user);
}

/**
 * Ma'lumotnoma yozuvlarini yozish — web v2 `features/dictionaries/useDictionaries.ts`
 * `canManageDictionaries` 1:1: sayt master-admini va kadr. Ministr — yo'q (server
 * `require_structure_manager` uni rad etadi). `admin` hisobi bu sahifaga umuman kirmaydi
 * (v2 menyusida faqat tizim modullari).
 */
export function canManageDictionaries(user?: User | null): boolean {
  return isSiteMasterAdmin(user) || isHR(user);
}

/** Ish rejasini yozish — v2 WorkPlanPage: canManageStructure || ministr || deputy. */
export function canWriteWorkPlan(user?: User | null): boolean {
  return canManageStructure(user) || isMinister(user) || isDeputy(user);
}

/** Malaka oshirish yozuvlarini yozish — v2 TrainingsPage: canManageEmployees (kadr/bosh admin) || ministr. */
export function canWriteTrainings(user?: User | null): boolean {
  return isHR(user) || isSiteMasterAdmin(user) || isMinister(user);
}

/** Interaktiv xizmat so'rovlarini ko'rib chiqish — v2 `canReviewServices` (server `can_manage`; ministr EMAS). */
export function canReviewServices(user?: User | null): boolean {
  return isHR(user) || isSiteMasterAdmin(user);
}

/** Shtat jadvalini yozish va «Muammolar» — v2 `canManageStaff` (ministr EMAS: backend 403). */
export function canManageStaff(user?: User | null): boolean {
  return isSiteMasterAdmin(user) || isHR(user);
}

/** Kechikish ma'lumotini ko'rishi mumkinmi — web v2 `canSeeLateness` 1:1 (asosiy rol bo'yicha). */
export function canSeeLateness(user?: User | null): boolean {
  if (user?.type === 'master-admin' || String(user?.type) === 'admin') return true;
  const primary = getMultiOrgRole(user);
  if (primary && ['hr', 'ministr', 'deputy', 'monitoring', 'dashboard'].includes(primary)) return true;
  return !!user?.is_line_manager;
}

/** «Mening jamoam»: whoever manages people (server `scoping.is_line_manager`, on /me). */
export function canSeeTeam(user?: User | null): boolean {
  return !!user?.is_line_manager;
}

/** Whoever the duty roster concerns: member, viewer, or a department that runs one; HR/master manage it. */
export function canSeeDuty(user?: User | null): boolean {
  if (isHR(user) || isMasterAdmin(user)) return true;
  return Boolean(user?.is_navbatchi || user?.is_navbatchi_viewer || user?.employee?.department?.has_navbatchilik);
}

export function isMinister(user?: User | null): boolean {
  return getMultiOrgRole(user) === 'ministr';
}

/**
 * The chairman of the board WITHOUT the site master-admin account type: he sees the business
 * modules but the server refuses his writes there (fleet, health roster, responsibles, tabel
 * settings, holidays, KPP, monitoring). Screens hide write controls with this.
 */
export function isChairmanViewOnly(user?: User | null): boolean {
  return isMinister(user) && !isSiteMasterAdmin(user);
}

export function isSecretariat(user?: User | null): boolean {
  return !!user?.is_secretariat;
}

export function canAccessChairmanTasks(user?: User | null): boolean {
  // Web parity (roleHelpers.js): secretariat (full CRUD), minister (view), and
  // the site master-admin.
  return isSecretariat(user) || isMinister(user) || isSiteMasterAdmin(user);
}

// CRUD gate for chairman tasks — the minister only views (web ChairmanTasksPage).
export function canManageChairmanTasks(user?: User | null): boolean {
  return isSecretariat(user) || isSiteMasterAdmin(user);
}

// ── Page visibility — web v2 module catalogue (navConfig.ts MODULES) ─────────
export type PageKey =
  | 'home' | 'orders' | 'letters' | 'guests' | 'projects'
  | 'employees' | 'attendance' | 'requests' | 'documents' | 'kpi'
  | 'timesheet' | 'assistant' | 'salary' | 'team' | 'birthdays' | 'news'
  | 'notifications' | 'profile' | 'support' | 'chairman' | 'directory' | 'terminals'
  | 'duty' | 'holidays'
  // v3: web v2 katalogining qolgan modullari (ekranlari to'lqinlarda — `ready`).
  | 'services' | 'zoom' | 'vehicles' | 'ijro' | 'chrono' | 'workPlan' | 'medical' | 'health' | 'medicalExam' | 'medicalRequests' | 'medicalReception' | 'medicalHead' | 'doctorDesk' | 'sanatorium' | 'weekendTabel'
  | 'registrationStatus' | 'orderTypes' | 'tempOrders' | 'staffPositions' | 'structure'
  | 'responsibles' | 'hrQuality' | 'trainings' | 'learning' | 'inspections' | 'reports'
  | 'dictionaries' | 'tabelSettings' | 'monitoring' | 'kpp' | 'videoGuide' | 'users'
  | 'registrations' | 'auditLog' | 'branches' | 'turnstiles' | 'customFields' | 'sysHealth' | 'lms'
  // 2026-10-06: telefondan «Keldim» belgilari (kadr ro'yxati). v2 bilan bir xil modul kaliti.
  | 'mobileCheckins'
  // Candidates referred to the departments one heads (web v2 talent reserve, `alsoForDeptHeads`).
  | 'talentReferrals';

/**
 * Hisobning ko'rsatiladigan ismi — v2 `getDisplayName` (employee.legal_name || username), mobil
 * xodim kartasi yo'q hisoblarning o'z yozuvidagi ismni ham o'qiydi: `admin.legal_name`,
 * kioskning `multi_modal_user.legal_name`; oxirida login, keyin e-pochta. Hech narsa yo'q — `null`.
 */
export function userDisplayName(user?: User | null): string | null {
  const pick = (...xs: (string | null | undefined)[]) => xs.map((x) => (x ?? '').trim()).find(Boolean) || null;
  return pick(
    user?.employee?.legal_name,
    user?.admin?.legal_name,
    user?.multi_modal_user?.legal_name,
    user?.username,
    user?.master_admin?.email,
    user?.admin?.email,
  );
}

/** Web v2 `RoleKey` — the key a module's audience is written in. */
export type RoleKey =
  | 'masterAdmin' | 'employee' | 'hr' | 'kpp' | 'chancellery' | 'ministr' | 'deputy'
  | 'accounting' | 'dashboard' | 'monitoring' | 'nazoratchi' | 'guest' | 'admin';

const MULTI_ORG_ROLE_KEYS: Record<string, RoleKey> = {
  ministr: 'ministr',
  deputy: 'deputy',
  hr: 'hr',
  chancellery: 'chancellery',
  kanselariya: 'chancellery',
  accounting: 'accounting',
  dashboard: 'dashboard',
  kpp: 'kpp',
  monitoring_operator: 'monitoring',
  monitoring: 'monitoring',
  nazoratchi: 'nazoratchi',
};

/**
 * A post/kiosk account: KPP or monitoring. NOT an employee — no department and
 * no position — but it does have a branch (and may have several), which is the
 * only thing that scopes it. The web makes the same distinction.
 */
export function isSeparateAccount(user?: User | null): boolean {
  const t = user?.type;
  if (!t) return false;
  return t !== 'employee' && t !== 'admin' && t !== 'master-admin' && t !== 'guest';
}

/** Web v2 getRoleKey 1:1 — the user's primary role as an audience key. */
export function getRoleKey(user?: User | null): RoleKey {
  if (user?.type === 'guest') return 'guest';
  const role = getMultiOrgRole(user);
  if (role && MULTI_ORG_ROLE_KEYS[role]) return MULTI_ORG_ROLE_KEYS[role];
  if (isSiteMasterAdmin(user)) return 'masterAdmin';
  if (isBranchAdmin(user)) return 'admin';
  if (isSeparateAccount(user)) return user?.type === 'kpp' ? 'kpp' : 'monitoring';
  return 'employee';
}

const ALL: RoleKey[] = [
  'masterAdmin', 'ministr', 'deputy', 'hr', 'chancellery',
  'accounting', 'dashboard', 'monitoring', 'kpp', 'nazoratchi', 'employee',
];
const ADMIN_ONLY: RoleKey[] = ['masterAdmin'];
const ADMIN_HR_LEAD: RoleKey[] = ['masterAdmin', 'hr', 'ministr', 'deputy'];
const ADMIN_HR: RoleKey[] = ['masterAdmin', 'hr'];
// The chairman sees the business modules (web v2 ADMIN_HR_CHAIR) — view-only where the server gives
// the role no write. The working desks of others stay out (order types, temporary orders, module
// responsibles, holidays, tabel settings, monitoring, KPP), like the technical consoles; the master
// admin can give any of them back through `nav.modules`. `deputy` is NOT part of it.
const ADMIN_HR_CHAIR: RoleKey[] = ['masterAdmin', 'hr', 'ministr'];

type ModuleGate = (user: User | null | undefined) => boolean;
type ModuleDef = {
  /** web v2 module key — the id stored in the `nav.modules` setting. NEVER rename. */
  key: string;
  defaultRoles: RoleKey[];
  /** A department head passes the role audience (web v2 `alsoForDeptHeads`). */
  deptHeads?: boolean;
  /** Gates no setting may override (data- or licence-bound). */
  gates?: ModuleGate[];
  /** Also open to a system admin (admin account / AKT employee), web SYSTEM_ADMIN_KEYS. */
  systemAdmin?: boolean;
  /**
   * v3: mobil ekrani bormi. `false` — modul HECH KIMGA ko'rinmaydi (singan havola
   * bo'lmasin); tegishli to'lqin ekranni qurgach `true` bo'ladi. Default `true`.
   */
  ready?: boolean;
};

const needsEmployee: ModuleGate = (u) => !!u?.employee?.id || isSiteMasterAdmin(u);
// v2 navConfig darvozalari (needsMedical / needsHealth / needsReports / needsFleet).
const needsMedical: ModuleGate = (u) => u?.medical_enabled === true;
// Tibbiy ko'rik kuni: xodimning O'Z sahifasi (klinika `medical_enabled` darvozasidan tashqari) va
// shtatdagi shifokorning ish joyi. Taklif etilgan shifokor (`external-doctor`) xodim EMAS.
//
// SERVER SUPPORT: the app update reaches phones over the air, on its own schedule, while the
// server is deployed separately. A server that knows the examination day sends
// `medical_reception` (true or false) in /auth/me; an older one does not send the key at all,
// and then these screens would have nothing to talk to — so they stay out of the menu until
// the server is there.
const serverHasExam = (u: Parameters<ModuleGate>[0]) => typeof u?.medical_reception === 'boolean';
const needsOwnExam: ModuleGate = (u) => serverHasExam(u) && !!u?.employee?.id && u?.type !== 'external-doctor';
// Branch exam requests: both flags arrive with the feature; an older server sends neither, and then
// there is nothing to talk to — the screen stays out of the menu.
const needsMedicalRequests: ModuleGate = (u) =>
  u?.medical_enabled === true && (u?.medical_can_request === true || u?.medical_can_answer === true);
// Reception desk and head doctor screens (v2 navConfig). The chairman reads both without acting.
const needsMedicalReception: ModuleGate = (u) =>
  u?.medical_enabled === true && u.type !== 'external-doctor' && (u.medical_reception === true || hasMultiOrgRole(u, 'ministr'));
const needsMedHead: ModuleGate = (u) =>
  u?.medical_enabled === true && (u.is_med_head === true || hasMultiOrgRole(u, 'ministr'));
const needsStaffDoctor: ModuleGate = (u) => serverHasExam(u) && u?.is_doctor === true && u?.type !== 'external-doctor';
const isDeptHead: ModuleGate = (u) => (u?.headed_department_ids?.length ?? 0) > 0;
const needsSanatorium: ModuleGate = (u) => (u?.sanatorium_roles?.length ?? 0) > 0;
// Rest-day tabel: the server may not have `/weekend-tabel` yet (OTA ships before the backend) —
// hidden until the probe in `lib/serverCaps.ts` has seen the route.
const needsWeekendServer: ModuleGate = () => weekendTabelSupported() === true;
// The chairman reads the health roster (view only — see useHealthBranch).
const needsHealth: ModuleGate = (u) => !!u?.nurse_branch_ids?.length || isSiteMasterAdmin(u) || isMinister(u);
const needsFleet: ModuleGate = (u) =>
  // The chairman opens the fleet read-only; the server's /vehicles/access `can_view` is the final say.
  isSiteMasterAdmin(u) || isMinister(u) || !!u?.transport_branch_ids?.length || !!u?.transport_approver_branch_ids?.length ||
  // The barrier section lives inside Avtopark (web canSeeFleet).
  u?.can_manage_parking === true;

/** v2 `canSeeReports` — modul darvozasi (server `services/reports/access.py` bilan bir xil). */
export function reportsGate(user?: User | null): boolean {
  return (
    isMasterAdmin(user) ||
    user?.type === 'admin' ||
    isHR(user) ||
    isDeputy(user) ||
    isAccounting(user) ||
    isKpiAdmin(user) ||
    !!user?.is_line_manager
  );
}

/**
 * ⚠️ THE MODULE CATALOGUE — copied from web v2 `navConfig.ts` MODULES, keyed by
 * the mobile page. `defaultRoles` is the FALLBACK: the master admin's
 * `nav.modules` setting (system-settings) wins, exactly as on the web.
 */
const MODULE_FOR_PAGE: Partial<Record<PageKey, ModuleDef>> = {
  home: { key: 'home', defaultRoles: [...ALL, 'guest'] },
  chairman: { key: 'chairmanTasks', defaultRoles: ALL, gates: [(u) => canAccessChairmanTasks(u)] },
  kpi: { key: 'kpi', defaultRoles: ALL, gates: [(u) => u?.kpi_enabled !== false] },
  team: { key: 'team', defaultRoles: ALL, gates: [canSeeTeam] },
  support: { key: 'support', defaultRoles: ALL, gates: [needsEmployee] },
  projects: { key: 'projects', defaultRoles: ALL },
  news: { key: 'news', defaultRoles: ALL },
  orders: { key: 'orders', defaultRoles: ALL },
  letters: { key: 'letters', defaultRoles: ALL },
  documents: { key: 'documents', defaultRoles: ALL },
  employees: { key: 'employees', defaultRoles: ADMIN_HR_LEAD },
  // Org-wide attendance (the donut + roster). A person's OWN day is 'timesheet'.
  attendance: {
    key: 'attendance',
    defaultRoles: ['masterAdmin', 'hr', 'accounting', 'monitoring', 'nazoratchi', 'deputy', 'ministr'],
  },
  timesheet: {
    key: 'myAttendance',
    defaultRoles: ['employee', 'accounting', 'dashboard', 'chancellery', 'kpp', 'deputy', 'ministr'],
  },
  guests: { key: 'guests', defaultRoles: ALL },
  directory: { key: 'phone', defaultRoles: ALL },
  duty: { key: 'duty', defaultRoles: ALL, gates: [canSeeDuty] },
  requests: { key: 'requestPermission', defaultRoles: ALL },
  holidays: { key: 'holidays', defaultRoles: ADMIN_HR },
  terminals: { key: 'hik', defaultRoles: ADMIN_ONLY, systemAdmin: true },

  // ── v3: qolgan v2 modullari (W2–W6). `ready: false` — ekran hali yo'q; W6 dan keyin bunday modul yo'q. ──
  services: { key: 'services', defaultRoles: [...ALL, 'guest'] },
  zoom: { key: 'zoom', defaultRoles: ALL },
  vehicles: { key: 'vehicles', defaultRoles: ALL, gates: [needsFleet] },
  ijro: { key: 'ijro', defaultRoles: ALL },
  // Topshiriqlar xronologiyasi (v2 2026-10-26): executors come from any branch;
  // the server shows each person only the tasks they take part in.
  chrono: { key: 'chrono', defaultRoles: ALL },
  workPlan: { key: 'workPlan', defaultRoles: ADMIN_HR_LEAD },
  medical: { key: 'medical', defaultRoles: ALL, gates: [needsMedical] },
  health: { key: 'health', defaultRoles: ALL, gates: [needsHealth] },
  medicalExam: { key: 'medicalExam', defaultRoles: ALL, gates: [needsOwnExam] },
  medicalRequests: { key: 'medicalRequests', defaultRoles: ALL, gates: [needsMedicalRequests] },
  medicalReception: { key: 'medicalReception', defaultRoles: ALL, gates: [needsMedicalReception] },
  medicalHead: { key: 'medicalHead', defaultRoles: ALL, gates: [needsMedHead] },
  doctorDesk: { key: 'doctorDesk', defaultRoles: ALL, gates: [needsStaffDoctor] },
  sanatorium: { key: 'sanatorium', defaultRoles: ALL, gates: [needsSanatorium] },
  registrationStatus: { key: 'registrationStatus', defaultRoles: ['guest'] },
  orderTypes: { key: 'orderTypes', defaultRoles: ADMIN_HR },
  tempOrders: { key: 'tempOrders', defaultRoles: ADMIN_HR },
  staffPositions: { key: 'staffPositions', defaultRoles: ADMIN_HR_LEAD },
  structure: { key: 'structure', defaultRoles: ALL },
  responsibles: { key: 'responsibles', defaultRoles: ADMIN_HR },
  hrQuality: { key: 'hrQuality', defaultRoles: ADMIN_HR_CHAIR },
  trainings: { key: 'trainings', defaultRoles: ALL },
  learning: { key: 'learning', defaultRoles: ALL },
  inspections: { key: 'inspections', defaultRoles: ADMIN_HR_LEAD },
  // Xizmat safaridagi xodimlarning telefon belgilari — kadr ko'radi va bekor qiladi (v2 `mobileCheckins`).
  mobileCheckins: { key: 'mobileCheckins', defaultRoles: ADMIN_HR_CHAIR },
  reports: {
    key: 'reports',
    defaultRoles: ['masterAdmin', 'ministr', 'deputy', 'hr', 'accounting', 'employee'],
    gates: [reportsGate],
  },
  dictionaries: { key: 'dictionaries', defaultRoles: ALL },
  tabelSettings: { key: 'tabelSettings', defaultRoles: ADMIN_HR },
  weekendTabel: { key: 'weekendTabel', defaultRoles: ADMIN_HR_LEAD, gates: [needsWeekendServer] },
  monitoring: { key: 'monitoring', defaultRoles: ['masterAdmin', 'monitoring'] },
  kpp: { key: 'kpp', defaultRoles: ['kpp', 'masterAdmin'] },
  videoGuide: { key: 'videoGuide', defaultRoles: ALL },
  users: { key: 'users', defaultRoles: ADMIN_ONLY },
  registrations: { key: 'registrations', defaultRoles: ADMIN_ONLY, systemAdmin: true },
  auditLog: { key: 'auditLog', defaultRoles: ADMIN_ONLY },
  branches: { key: 'branches', defaultRoles: ADMIN_ONLY, systemAdmin: true },
  turnstiles: { key: 'turnstiles', defaultRoles: ADMIN_ONLY, systemAdmin: true },
  customFields: { key: 'customFields', defaultRoles: ADMIN_ONLY, systemAdmin: true },
  sysHealth: { key: 'sysHealth', defaultRoles: ADMIN_ONLY },
  lms: { key: 'lms', defaultRoles: ADMIN_ONLY },
  // Shares web v2's `registrations` module key: its on/off and branch settings apply here too.
  talentReferrals: { key: 'registrations', defaultRoles: [], deptHeads: true, gates: [isDeptHead] },
};

/** v3: modulning mobil ekrani bormi (katalogda `ready !== false`). Katalogda yo'q sahifa — tayyor. */
export function isModuleReady(key: PageKey): boolean {
  return MODULE_FOR_PAGE[key]?.ready !== false;
}

/** Saved shape of the `nav.modules` system setting. Absent module or field = default. */
export type NavModuleOverrides = Record<
  string,
  { enabled?: boolean; roles?: string[]; branches?: number[] } | undefined
>;

// Latest `nav.modules` value (system-settings). Set by useNavSettings(); until
// it arrives — or if the request fails — the defaults apply, so the menu never
// goes blank because a settings call was slow (web AppShell does the same).
let navOverrides: NavModuleOverrides | undefined;

export function setNavOverrides(next: NavModuleOverrides | undefined): void {
  navOverrides = next;
}

/** Post/kiosk accounts get the post screens only (web POST_ACCOUNT_KEYS): the shared
 *  ones plus the ONE watch screen this post works on (kpp → kpp, else monitoring). */
function postAccountPages(user: User | null | undefined): PageKey[] {
  return ['home', 'directory', 'guests', user?.type === 'kpp' ? 'kpp' : 'monitoring'];
}

/**
 * v2 menyusida YO'Q sahifalar — v2 ularni qayerda ko'rsatsa, shunga ko'ra:
 *  - `profile` — v2 sarlavhasidagi profil menyusi HAR KIMDA.
 *  - `notifications` — v2 qo'ng'iroqchasi ham har kimda (mehmonda ham), LEKIN server mehmonga
 *    `/notifications` ni yopadi (403 `guest_forbidden`, `core/security._GUEST_ALLOWED_EXACT`):
 *    v2 da mehmon qo'ng'iroqchasi har daqiqa 403 oladi. Mobil buni takrorlamaydi — mehmondan tashqari hammaga.
 *  - `birthdays` — v2 da alohida sahifa yo'q, faqat xodim / kadr bosh panellaridagi
 *    «Tug'ilgan kunlar» bloki. Mehmon (bosh sahifasi — ariza holati), `admin` hisobi
 *    (→ /filiallar) va post/kiosk hisoblari (→ /kpp, /monitoring) bu panellarni ko'rmaydi —
 *    tasdiqlanmagan mehmonga xodimlar ismi/lavozimi chiqmasin.
 *  - `salary` — v2 da oylik sahifasi umuman yo'q: hech kimga.
 */
function offCatalogueAccess(user: User | null | undefined, key: PageKey): boolean {
  switch (key) {
    case 'profile':
      return true;
    case 'notifications':
      return !!user && user.type !== 'guest';
    case 'birthdays':
      return !!user && user.type !== 'guest' && !isBranchAdmin(user) && !isSeparateAccount(user);
    default:
      return false;
  }
}

/** Whether the given user may see a page. Mirrors web v2 getNavForUser. */
export function canAccessPage(
  user: User | null | undefined,
  key: PageKey,
  overrides: NavModuleOverrides | undefined = navOverrides,
): boolean {
  // LLM assistant is not a web v2 menu module. The backend gates /llm/*
  // (require_llm_access) to admin / master-admin / HR / deputy / ministr.
  if (key === 'assistant') {
    return isMasterAdmin(user) || user?.type === 'admin' || isHR(user) || isDeputy(user);
  }
  const mod = MODULE_FOR_PAGE[key];
  if (mod?.ready === false) return false;
  // Pages outside the v2 catalogue — mirrored from where v2 actually shows them.
  if (!mod) return offCatalogueAccess(user, key);

  const cfg = overrides?.[mod.key];
  if (cfg?.enabled === false) return false;
  const systemAdmin = !!mod.systemAdmin && canMonitorTerminals(user);
  // A pure `admin` account has no employee card: system screens only.
  if (isBranchAdmin(user)) return systemAdmin;
  if (isSeparateAccount(user)) return postAccountPages(user).includes(key);
  const audience = (cfg?.roles ?? mod.defaultRoles) as string[];
  const deptHead = !!mod.deptHeads && isDeptHead(user);
  // Whoever watches the branch has the «Attendance» tab for that; their own days are a module.
  // The web leaves HR and the inspectors without one, the phone does not (2026-12-22).
  const ownDay = key === 'timesheet' && !!user?.employee?.id && canAccessPage(user, 'attendance', overrides);
  if (!audience.includes(getRoleKey(user)) && !systemAdmin && !deptHead && !ownDay) return false;
  // Branch-scoped module: an empty list means everywhere.
  const onlyIn = cfg?.branches ?? [];
  const branchId = resolveEmployeeBranchId(user?.employee);
  if (onlyIn.length > 0 && branchId != null && !onlyIn.map(Number).includes(Number(branchId))) return false;
  return (mod.gates ?? []).every((g) => g(user));
}

/**
 * Sees the passes of the whole branch as they happen: the «Attendance» tab opens on them,
 * and the person's own days are in Modules.
 */
export const watchesAttendance = (user?: User | null): boolean => canAccessPage(user, 'attendance');

/** Where a person's own days are. */
export const ownDaysRoute = (user?: User | null): '/tabel' | '/(tabs)/attendance' =>
  watchesAttendance(user) ? '/tabel' : '/(tabs)/attendance';

/**
 * Turniket/HikCentral monitoringiga kira oladimi (backend `require_system_admin`
 * bilan 1:1): `admin` hisobi, master-admin yoki AKT roli berilgan xodim.
 * Ministr bu yerga KIRMAYDI — `isMasterAdmin` uni ham qamrab olgani uchun
 * `isSiteMasterAdmin` ishlatiladi.
 */
export function canMonitorTerminals(user?: User | null): boolean {
  return (
    user?.type === 'admin' ||
    isSiteMasterAdmin(user) ||
    (user?.akt_branch_ids?.length ?? 0) > 0
  );
}

// Subtitle for employee pickers: job position (+ head-of-department prefix).
export function employeeSubLabel(emp?: Employee): string {
  const jobPos =
    (typeof emp?.job_position === 'object' ? emp?.job_position?.name : (emp?.job_position as any)) || '';
  return jobPos || i18n.t('status.noPosition');
}

// i18n note (same trade-off as orderStatus.ts): the category CODES (the Record
// keys 'vacation', 'business_trip', 'sick_leave') are backend contract
// identifiers and are NOT translated. The map holds `labelKey`s and the label
// is resolved via i18n.t() at call time in translateCategory() so it follows
// the current language.
export const ORDER_CATEGORY_TRANSLATIONS: Record<string, string> = {
  vacation: 'status.categoryLeave',
  business_trip: 'status.categoryBusinessTrip',
  sick_leave: 'status.categorySickLeave',
};

export function translateCategory(name?: string): string {
  if (!name) return i18n.t('status.categoryDefault');
  const key = ORDER_CATEGORY_TRANSLATIONS[name];
  return key ? i18n.t(key) : name;
}
