// KPP posti (web v2 KppPage porti): mehmonlarni oxirgi tashrif kuni bo'yicha
// guruhlash va o'tishlarni sanash — sof funksiyalar.
import dayjs from 'dayjs';
import type { User, Visitor } from '@/types';
import type { CarRide, VisitorVehicleRequest } from '../api/queries';
import { primaryBranchId, userBranchIds } from '@/utils/userBranch';

export const NO_VISIT = 'none';

/** A guest row as the post sees it: the visitor plus the car data the server attaches (web v2 `Guest`). */
export type KppGuest = Visitor & {
  created_at?: string;
  vehicle_request?: VisitorVehicleRequest | null;
  car_ride?: CarRide | null;
};

export type VisitorGroup = { key: string; items: Visitor[] };

/** Oxirgi tashrif (yo'q bo'lsa yaratilgan) kuni bo'yicha; yangi kun birinchi, tashrifsizlar oxirida. */
export function groupVisitorsByDay(visitors: Visitor[]): VisitorGroup[] {
  const map = new Map<string, Visitor[]>();
  for (const g of visitors) {
    const d = g.last_visit_time || (g as Visitor & { created_at?: string }).created_at;
    const key = d ? dayjs(d).format('YYYY-MM-DD') : NO_VISIT;
    map.set(key, [...(map.get(key) ?? []), g]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => (a === NO_VISIT ? 1 : b === NO_VISIT ? -1 : b.localeCompare(a)))
    .map(([key, items]) => ({ key, items }));
}

export function countPasses(events: { direction_type?: string | null }[]): { entered: number; exited: number } {
  let entered = 0;
  let exited = 0;
  for (const e of events) {
    if (e.direction_type === 'entrance') entered++;
    else if (e.direction_type === 'exit') exited++;
  }
  return { entered, exited };
}

/**
 * Mehmonlar ro'yxati qaysi filial bo'yicha so'raladi. Xodim — asosiy filiali; kiosk / admin — yagona
 * filiali (`utils/userBranch`; real `/auth/me` da kioskning filiali `multi_modal_user` da). Bir nechta
 * filialli post yoki o'z filiali yo'q global hisob — filialsiz: server so'rovni hisobning o'z
 * filiallariga o'zi toraytiradi (v2 da bunday postning sarlavha filiali ham tanlanmagan bo'ladi).
 */
export function kppBranchId(user?: User | null): number | undefined {
  if (user?.employee) return primaryBranchId(user);
  const ids = userBranchIds(user);
  return ids.length === 1 ? ids[0] : undefined;
}

export type GuestCar = { id: number; plate: string; model: string | null; owner: boolean; pending: boolean };

/**
 * The car a guest comes in — their own or the one they ride in (web v2 `guestCar`). A car still waiting
 * for the parking manager counts too (shown as «Tasdiqlanmagan»); a rejected one never does.
 */
export function guestCar(g: KppGuest): GuestCar | null {
  const own = g.vehicle_request;
  if (own && own.status !== 'rejected') {
    return { id: own.id, plate: own.plate_number, model: own.vehicle_model, owner: true, pending: own.status === 'pending' };
  }
  const ride = g.car_ride;
  if (ride && ride.status !== 'rejected') {
    return { id: ride.request_id, plate: ride.plate_number, model: ride.vehicle_model, owner: false, pending: ride.status === 'pending' };
  }
  return null;
}

export type KppEntry =
  | { kind: 'guest'; guest: KppGuest }
  | { kind: 'car'; id: number; plate: string; model: string | null; pending: boolean; members: KppGuest[] };

export type KppDayGroup = { key: string; items: KppEntry[] };

/**
 * Day groups of the guests list (web v2 `grouped`): guests in one car stay together under its plate, in the
 * day group of whoever of them came latest; the owner leads. Newest day first, no-visit group last.
 */
export function groupKppEntries(visitors: KppGuest[]): KppDayGroup[] {
  const dayOf = (g: KppGuest) => {
    const d = g.last_visit_time || g.created_at;
    return d ? dayjs(d).format('YYYY-MM-DD') : NO_VISIT;
  };
  const later = (a: string, b: string) => (a === NO_VISIT ? b : b === NO_VISIT ? a : a > b ? a : b);
  const cars = new Map<number, { entry: Extract<KppEntry, { kind: 'car' }>; day: string }>();
  const order: { day: string; entry: KppEntry }[] = [];
  for (const g of visitors) {
    const car = guestCar(g);
    if (!car) {
      order.push({ day: dayOf(g), entry: { kind: 'guest', guest: g } });
      continue;
    }
    const seen = cars.get(car.id);
    if (seen) {
      if (car.owner) seen.entry.members.unshift(g);
      else seen.entry.members.push(g);
      seen.day = later(seen.day, dayOf(g));
      continue;
    }
    const entry: Extract<KppEntry, { kind: 'car' }> = {
      kind: 'car',
      id: car.id,
      plate: car.plate,
      model: car.model,
      pending: car.pending,
      members: [g],
    };
    const slot = { entry, day: dayOf(g) };
    cars.set(car.id, slot);
    order.push(slot);
  }
  const map = new Map<string, KppEntry[]>();
  for (const { day, entry } of order) map.set(day, [...(map.get(day) ?? []), entry]);
  return [...map.entries()]
    .sort(([a], [b]) => (a === NO_VISIT ? 1 : b === NO_VISIT ? -1 : b.localeCompare(a)))
    .map(([key, items]) => ({ key, items }));
}

/** How many guests an entry list holds (a car counts all its people). */
export function entryCount(list: KppEntry[]): number {
  return list.reduce((n, e) => n + (e.kind === 'car' ? e.members.length : 1), 0);
}

/** Where a car's permit window stands now (web v2 `windowState`). */
export function carWindowState(r: { valid_from: string | null; valid_until: string | null }, now = Date.now()): 'now' | 'soon' | 'left' {
  if (r.valid_until && new Date(r.valid_until).getTime() <= now) return 'left';
  if (r.valid_from && new Date(r.valid_from).getTime() > now) return 'soon';
  return 'now';
}
