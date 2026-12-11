// The walk through the sanatorium module. Only what THIS person sees is in it: the list follows the roles and the
// switched-on sections, the same rules the menus use (`SECTION_GROUPS`, the role tables of the home screens).
import type { TFunction } from 'i18next';
import type { IconName } from '@/components/Icon';
import { SECTION_GROUPS, visibleGroups } from '../simple/sectionGroups';
import type { SanRole } from '../types';
import type { SanFeatureKey } from '../utils/features';
import { EXTERNAL_ROUTES } from '../utils/staffParity';

export interface GuideStep {
  id: string;
  icon: IconName;
  title: string;
  text: string;
  /** Screen of the section the step is about; the secondary button opens it. */
  route?: string;
}

export interface GuideWho {
  roles: SanRole[];
  readOnly: boolean;
  external: boolean;
  on: (key: SanFeatureKey) => boolean;
}

/** Roles that may open a screen the section groups do not list. */
const EXTRA: Record<string, SanRole[]> = {
  '/sanatorium': ['registrar', 'doctor', 'nurse', 'room_keeper', 'kitchen', 'housekeeper', 'manager'],
  '/sanatorium-doctor': ['doctor'], '/sanatorium-nurse': ['nurse'], '/sanatorium-my-lists': ['doctor'], '/sanatorium-card-scan': ['nurse'],
  '/sanatorium-my-guests': ['nurse', 'doctor'], '/sanatorium-menu': ['registrar', 'kitchen'], '/sanatorium-conclusions': ['registrar', 'manager'],
  '/sanatorium-all': ['registrar'],
};

export function canOpenRoute(route: string, who: GuideWho): boolean {
  if (who.external && !EXTERNAL_ROUTES.includes(route)) return false;
  const link = SECTION_GROUPS.flatMap((g) => g.links).find((l) => l.route === route);
  const allowed = link ? link.roles : EXTRA[route];
  if (!allowed || !allowed.some((r) => who.roles.includes(r))) return false;
  return !link?.feature || who.on(link.feature);
}

export function guideSteps(who: GuideWho, t: TFunction): GuideStep[] {
  const out: GuideStep[] = [];
  const { roles, readOnly, external, on } = who;
  const has = (r: SanRole) => roles.includes(r);
  const registrar = has('registrar');
  const tx = (k: string, p?: Record<string, unknown>) => t(`sanGuide.step.${k}` as never, p as never) as unknown as string;
  /** `needs`: the step is about a section, so it is dropped when this person cannot open it (role or switched off). */
  const add = (id: string, icon: IconName, route?: string, p?: Record<string, unknown>, textKey = id, needs = false) => {
    if (out.some((s) => s.id === id)) return;
    if (needs && route && !canOpenRoute(route, who)) return;
    out.push({ id, icon, title: tx(`${id}T`, p), text: tx(textKey, p), ...(route && route !== '/sanatorium' && canOpenRoute(route, who) ? { route } : {}) });
  };
  const groups = visibleGroups((...r) => r.some((x) => roles.includes(x)) && !external, on);
  const place = (key: 'guests' | 'rooms' | 'service' | 'manage', icon: IconName) => {
    const g = groups.find((x) => x.key === key);
    if (!g || g.links.length < 2) return;
    add(key, icon, g.links[0]!.route, { list: g.links.map((l) => t(l.labelKey as never)).join(', ') });
  };

  add('tabs', 'board', '/sanatorium', undefined, registrar ? 'tabs' : 'tabsOther');
  if (registrar) {
    if (readOnly) add('watch', 'eye', '/sanatorium');
    else {
      add('arrive', 'plus', '/sanatorium-arrive');
      add('search', 'guest', '/sanatorium');
      add('today', 'checklist', '/sanatorium');
    }
    if (has('manager')) add('conclusions', 'doc', '/sanatorium-conclusions');
    place('guests', 'users'); place('rooms', 'building'); place('service', 'gift'); place('manage', 'settings');
    if (readOnly) add('analytics', 'chart', '/sanatorium-analytics');
    else {
      add('setStaff', 'users', '/sanatorium-settings');
      add('setRegime', 'clock', '/sanatorium-settings');
      add('setFeatures', 'settings', '/sanatorium-settings');
    }
  }
  if (has('doctor')) {
    add('queue', 'checklist', '/sanatorium-doctor');
    add('call', 'phone', '/sanatorium-doctor');
    add('visit', 'edit', '/sanatorium-doctor');
    add('scanDoctor', 'qr', '/sanatorium-doctor');
    add('lists', 'checklist', '/sanatorium-my-lists');
    if (!registrar) add('guestsDoctor', 'guest', '/sanatorium-guests', undefined, 'guestsDoctor', true);
  }
  if (has('nurse')) {
    add('scanNurse', 'qr', '/sanatorium-card-scan');
    add('myGuests', 'users', '/sanatorium-my-guests');
    add('done', 'check', '/sanatorium-nurse');
    if (!registrar) add('schedule', 'board', '/sanatorium-schedule', undefined, 'schedule', true);
  }
  if (!registrar && has('kitchen')) {
    add('kitchenMenu', 'gift', '/sanatorium-kitchen', undefined, 'kitchenMenu', true);
    add('menuCopy', 'orders', '/sanatorium-menu', undefined, 'menuCopy', true);
    add('diet', 'checklist', '/sanatorium-diets', undefined, 'diet', true);
  }
  if (!registrar && has('room_keeper')) {
    add('roomsKeeper', 'building', '/sanatorium-rooms', undefined, 'roomsKeeper', true);
    add('bookingsKeeper', 'orders', '/sanatorium-bookings', undefined, 'bookingsKeeper', true);
  }
  if (!registrar && (has('housekeeper') || has('room_keeper'))) add('cleaning', 'checklist', '/sanatorium-housekeeping', undefined, 'cleaning', true);

  add('bell', 'bell');
  add('tools', 'settings');
  add('end', 'help');
  return out;
}

/** The one role the greeting names: the widest first. */
export function guideRole(roles: SanRole[], readOnly: boolean): SanRole {
  const order: SanRole[] = readOnly ? ['manager', 'registrar'] : ['registrar', 'doctor', 'nurse', 'room_keeper', 'kitchen', 'housekeeper', 'manager'];
  return order.find((r) => roles.includes(r)) ?? 'registrar';
}
