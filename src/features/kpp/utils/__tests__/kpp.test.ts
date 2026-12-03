import { groupVisitorsByDay, countPasses, kppBranchId, guestCar, groupKppEntries, entryCount, carWindowState, type KppGuest } from '../kpp';
import type { User, Visitor } from '@/types';

const v = (id: number, last_visit_time?: string, created_at?: string) =>
  ({ id, legal_name: `G${id}`, last_visit_time, created_at }) as unknown as Visitor;

describe('groupVisitorsByDay', () => {
  it("kun bo'yicha, yangisi birinchi, tashrifsizlar oxirida", () => {
    const groups = groupVisitorsByDay([
      v(1, '2026-09-29T10:00:00'),
      v(2),
      v(3, '2026-09-30T08:00:00'),
      v(4, undefined, '2026-09-28T09:00:00'),
      v(5, '2026-09-30T12:00:00'),
    ]);
    expect(groups.map((g) => g.key)).toEqual(['2026-09-30', '2026-09-29', '2026-09-28', 'none']);
    expect(groups[0].items.map((x) => x.id)).toEqual([3, 5]);
    expect(groups[3].items.map((x) => x.id)).toEqual([2]);
  });

  it("bo'sh ro'yxat", () => expect(groupVisitorsByDay([])).toEqual([]));
});

describe('countPasses', () => {
  it('kirish/chiqish soni', () => {
    expect(
      countPasses([{ direction_type: 'entrance' }, { direction_type: 'exit' }, { direction_type: 'entrance' }, {}]),
    ).toEqual({ entered: 2, exited: 1 });
  });
});

describe('kppBranchId', () => {
  // REAL `/auth/me` (qa.kpp, 2026-10-05): employee null, filial multi_modal_user da.
  const kiosk = (ids: number[]) =>
    ({ id: 931116, type: 'kpp', employee: null, multi_modal_user: { role: 'kpp', organization_branch_ids: ids } }) as unknown as User;

  it("kiosk: yagona filiali; bir nechta bo'lsa — filialsiz (server o'zi toraytiradi)", () => {
    expect(kppBranchId(kiosk([1]))).toBe(1);
    expect(kppBranchId(kiosk([1, 4]))).toBeUndefined();
    expect(kppBranchId(kiosk([]))).toBeUndefined();
  });

  it("xodim — asosiy filiali; admin — o'z filiali; master — filialsiz", () => {
    const emp = {
      id: 1,
      type: 'employee',
      employee: { id: 2, legal_name: 'X', is_multi_org_user: true, multi_org_employee_role: 'kpp', primary_organization_branch_id: 6, organization_branches: [{ id: 8, name: 'B' }] },
    } as unknown as User;
    expect(kppBranchId(emp)).toBe(6);
    expect(kppBranchId({ id: 3, type: 'admin', employee: null, admin: { organization_branch_id: 4 } } as unknown as User)).toBe(4);
    expect(kppBranchId({ id: 4, type: 'master-admin', employee: null } as unknown as User)).toBeUndefined();
  });
});

describe('guestCar / groupKppEntries (guests in one car)', () => {
  const g = (id: number, extra: Record<string, unknown> = {}, last = '2026-12-03T09:00:00') =>
    ({ id, legal_name: `G${id}`, last_visit_time: last || undefined, ...extra }) as unknown as KppGuest;
  const own = (rid: number, status = 'approved') => ({ id: rid, plate_number: '01A123BC', vehicle_model: 'Nexia', status });
  const ride = (rid: number, status = 'approved') => ({ request_id: rid, plate_number: '01A123BC', vehicle_model: 'Nexia', status });

  it('own car wins, ride otherwise, rejected or none gives null; pending is flagged', () => {
    expect(guestCar(g(1, { vehicle_request: own(5) }))).toEqual({ id: 5, plate: '01A123BC', model: 'Nexia', owner: true, pending: false });
    expect(guestCar(g(2, { car_ride: ride(5, 'pending') }))).toMatchObject({ id: 5, owner: false, pending: true });
    expect(guestCar(g(3, { vehicle_request: own(5, 'rejected'), car_ride: ride(6) }))).toMatchObject({ id: 6, owner: false });
    expect(guestCar(g(4, { vehicle_request: own(5, 'rejected') }))).toBeNull();
    expect(guestCar(g(5))).toBeNull();
  });

  it('groups people of one car under its plate, owner first, car in the day of the latest member', () => {
    const groups = groupKppEntries([
      g(1, { car_ride: ride(9) }, '2026-12-02T08:00:00'),
      g(2, {}, '2026-12-03T10:00:00'),
      g(3, { vehicle_request: own(9) }, '2026-12-03T07:00:00'),
      g(4, { car_ride: ride(8, 'pending') }, '2026-12-01T07:00:00'),
      g(6, { last_visit_time: undefined }, ''),
    ]);
    expect(groups.map((x) => x.key)).toEqual(['2026-12-03', '2026-12-01', 'none']);
    const car = groups[0].items.find((e) => e.kind === 'car');
    expect(car).toMatchObject({ kind: 'car', id: 9, pending: false });
    expect(car && car.kind === 'car' && car.members.map((m) => m.id)).toEqual([3, 1]);
    expect(groups[1].items[0]).toMatchObject({ kind: 'car', id: 8, pending: true });
    expect(entryCount(groups[0].items)).toBe(3);
  });
});

describe('carWindowState', () => {
  const now = new Date('2026-12-03T12:00:00').getTime();
  it('now / soon / left', () => {
    expect(carWindowState({ valid_from: '2026-12-03T08:00:00', valid_until: '2026-12-03T18:00:00' }, now)).toBe('now');
    expect(carWindowState({ valid_from: '2026-12-03T13:00:00', valid_until: null }, now)).toBe('soon');
    expect(carWindowState({ valid_from: null, valid_until: '2026-12-03T11:00:00' }, now)).toBe('left');
  });
});
