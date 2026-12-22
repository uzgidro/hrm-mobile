// What the home screen opens with for each kind of account: the designed set of blocks and
// their order, and the shortcuts. The rights are not decided here: a block or a shortcut the
// account may not use is dropped by `visibleHome` / `quickActions`.
import type { IconName } from '@/components/Icon';
import type { ModuleTintKey } from '@/theme/tokens';
import type { User } from '@/types';
import { canAccessPage, getRoleKey, isMinister, type PageKey } from '@/utils/roles';
import { homeBoardFor } from '@/utils/homeBoard';
import { canSeeSanatorium, hasSanRole } from '@/features/sanatorium/utils/sanatorium';
import type { SanRole } from '@/features/sanatorium/types';
import type { BuiltinKey } from './homeBlocks';

export type HomePersona =
  /** An employee, and one whose work is on their feet: nurse, doctor, sanatorium staff. */
  | 'employee' | 'duty'
  | 'head' | 'chairman' | 'deputy' | 'viewer' | 'accounting' | 'hr' | 'master';

export function homePersona(user: User | null | undefined): HomePersona {
  if (homeBoardFor(user) !== 'leader') {
    const duty =
      (!!user?.sanatorium_home && canSeeSanatorium(user)) ||
      (!!user?.nurse_branch_ids?.length && canAccessPage(user, 'health')) ||
      canAccessPage(user, 'doctorDesk');
    return duty ? 'duty' : 'employee';
  }
  if (isMinister(user)) return 'chairman';
  switch (getRoleKey(user)) {
    case 'masterAdmin': return 'master';
    case 'deputy': return 'deputy';
    case 'hr': return 'hr';
    case 'accounting': return 'accounting';
    case 'dashboard':
    case 'nazoratchi': return 'viewer';
    default: return 'head';
  }
}

// Cards tied to an account's own duty lead every list: whoever becomes a nurse later gets the
// card where the design puts it, whatever their role.
const DUTY = ['trip', 'sanatorium', 'doctor', 'health'] as const satisfies readonly BuiltinKey[];

export const PERSONA_HOME: Record<HomePersona, readonly BuiltinKey[]> = {
  employee: [...DUTY, 'hero', 'desk', 'quick', 'request', 'week', 'birthdays', 'today', 'quiz', 'news'],
  duty: [...DUTY, 'desk', 'myday', 'quick', 'request', 'today', 'birthdays', 'quiz', 'news'],
  head: [...DUTY, 'hero', 'leaves', 'desk', 'quick', 'week', 'birthdays', 'today', 'quiz', 'news'],
  chairman: [...DUTY, 'agenda', 'pulse', 'leaves', 'today', 'birthdays', 'composition', 'discipline', 'quiz', 'news'],
  deputy: [...DUTY, 'signing', 'presence', 'leaves', 'today', 'birthdays', 'composition', 'discipline', 'quiz', 'news'],
  viewer: [...DUTY, 'presence', 'desk', 'quick', 'late', 'live', 'myday', 'today', 'birthdays', 'quiz', 'news'],
  accounting: [...DUTY, 'presence', 'desk', 'quick', 'late', 'myday', 'today', 'birthdays', 'quiz', 'news'],
  hr: [...DUTY, 'presence', 'desk', 'quick', 'late', 'composition', 'week', 'birthdays', 'quiz', 'news'],
  master: [...DUTY, 'presence', 'desk', 'system', 'quick', 'late', 'composition', 'discipline', 'birthdays', 'quiz', 'news'],
};

export interface QuickAction {
  key: string;
  icon: IconName;
  tint: ModuleTintKey;
  labelKey: string;
  route: string;
}
type Shortcut = QuickAction & { page: PageKey; san?: SanRole[] };

const s = (key: string, page: PageKey, icon: IconName, tint: ModuleTintKey, route: string, san?: SanRole[]): Shortcut => ({
  key, page, icon, tint, route, labelKey: `dashboard.quick.${key}`, san,
});
const SHORTCUTS = {
  leave: s('leave', 'requests', 'checklist', 'pink', '/create-leave'),
  phone: s('phone', 'directory', 'phone', 'cyan', '/phone-directory'),
  guests: s('guests', 'guests', 'guest', 'amber', '/(tabs)/mehmonlar'),
  birthdays: s('birthdays', 'birthdays', 'gift', 'pink', '/birthdays'),
  attendance: s('attendance', 'attendance', 'clock', 'green', '/attendance-detail'),
  ijro: s('ijro', 'ijro', 'checklist', 'pink', '/ijro'),
  timesheet: s('timesheet', 'timesheet', 'calendar', 'green', '/tabel'),
  reports: s('reports', 'reports', 'chart', 'violet', '/hisobotlar'),
  orders: s('orders', 'orders', 'orders', 'orange', '/documents?seg=orders'),
  createOrder: s('createOrder', 'orders', 'plus', 'orange', '/create-order'),
  employees: s('employees', 'employees', 'idcard', 'violet', '/employees-list'),
  staff: s('staff', 'staffPositions', 'briefcase', 'violet', '/shtat'),
  users: s('users', 'users', 'users', 'grey', '/foydalanuvchilar'),
  branches: s('branches', 'branches', 'building', 'cyan', '/filiallar'),
  terminals: s('terminals', 'terminals', 'fingerprint', 'cyan', '/terminallar'),
  kpi: s('kpi', 'kpi', 'target', 'drop', '/kpi'),
  sanRequests: s('sanRequests', 'sanatorium', 'inbox', 'orange', '/sanatorium-requests', ['registrar']),
  sanRooms: s('sanRooms', 'sanatorium', 'building', 'cyan', '/sanatorium-rooms', ['registrar', 'room_keeper']),
  sanDoctor: s('sanDoctor', 'sanatorium', 'checklist', 'green', '/sanatorium-doctor', ['doctor']),
  sanNurse: s('sanNurse', 'sanatorium', 'bell', 'pink', '/sanatorium-nurse', ['nurse']),
  sanGuests: s('sanGuests', 'sanatorium', 'guest', 'amber', '/sanatorium-guests', ['registrar', 'room_keeper', 'doctor']),
} satisfies Record<string, Shortcut>;

const EVERYDAY: readonly (keyof typeof SHORTCUTS)[] = ['leave', 'phone', 'guests', 'birthdays', 'kpi'];
const QUICK: Partial<Record<HomePersona, readonly (keyof typeof SHORTCUTS)[]>> = {
  duty: ['sanRequests', 'sanRooms', 'sanDoctor', 'sanNurse', 'sanGuests', ...EVERYDAY],
  viewer: ['attendance', 'phone', 'guests', 'ijro', 'leave'],
  accounting: ['timesheet', 'reports', 'orders', 'attendance'],
  hr: ['createOrder', 'employees', 'staff', 'reports'],
  master: ['users', 'branches', 'terminals', 'employees'],
};
/** More than four do not fit a row at 360 px. */
export const QUICK_MAX = 4;

export function quickActions(user: User | null | undefined): QuickAction[] {
  return (QUICK[homePersona(user)] ?? EVERYDAY)
    .map((k): Shortcut => SHORTCUTS[k])
    .filter((a) => canAccessPage(user, a.page) && (!a.san || hasSanRole(user, ...a.san)))
    .slice(0, QUICK_MAX)
    .map(({ page: _page, san: _san, ...a }) => a);
}
