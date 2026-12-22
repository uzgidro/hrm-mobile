import type { BoardEvent } from '../utils/attendanceBoard';
import { feedDepartments, filterFeed, insidePasses, NO_FILTER, withFresh } from '../utils/feedFilter';

const ev = (id: number, who: Partial<BoardEvent>, dir: 'entrance' | 'exit' = 'entrance') =>
  ({ id, happen_time: `2026-12-22T09:0${id}:00`, direction_type: dir, ...who }) as BoardEvent;
const emp = (id: number, dep: number, name: string) => ({ employee_id: id, employee: { id, legal_name: name, department: { id: dep, name: `D${dep}` } } }) as Partial<BoardEvent>;
const A = emp(1, 1, 'Aliyev Anvar');
const B = emp(2, 2, 'Karimova Dilnoza');
const guest = { visitor_id: 7, visitor: { id: 7, legal_name: 'Mehmon Bir', organization_name: 'Org' } };
// Newest first, as the server sends them.
const day = [ev(5, A, 'exit'), ev(4, guest), ev(3, B), ev(2, B, 'exit'), ev(1, A)];
const ids = (f: Partial<typeof NO_FILTER>) => filterFeed(day, { ...NO_FILTER, ...f }).map((e) => e.id);

it('inside: only whose last pass is an entry, once each', () => {
  expect(insidePasses(day).map((e) => e.id)).toEqual([4, 3]);
  expect(ids({ dir: 'inside' })).toEqual([4, 3]);
});
it('direction, department, guests and search narrow together', () => {
  expect(ids({ dir: 'out' })).toEqual([5, 2]);
  expect(ids({ departmentId: 2 })).toEqual([3, 2]);
  expect(ids({ departmentId: 2, dir: 'in' })).toEqual([3]);
  expect(ids({ guests: true })).toEqual([4]);
  expect(ids({ search: 'каримова' })).toEqual([3, 2]);
  expect(ids({ phone: true })).toEqual([]);
});
it('departments come from the passes, each once', () => {
  expect(feedDepartments(day)).toEqual([{ value: 1, label: 'D1' }, { value: 2, label: 'D2' }]);
});
it('a socket pass goes on top until the server list has it', () => {
  const fresh = [ev(6, B)];
  expect(withFresh({ maxId: 5, latest: day }, fresh).map((e) => e.id)).toEqual([6, 5, 4, 3, 2, 1]);
  expect(withFresh({ maxId: 6, latest: day }, fresh)).toBe(day);
});
