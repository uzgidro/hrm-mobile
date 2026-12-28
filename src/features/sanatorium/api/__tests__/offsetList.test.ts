import { offsetInfinite, PAGE_SIZE } from '../queries';
import { roomSpecialties } from '../../utils/sections2';

const rows = (from: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: from + i }));
const next = (pages: { id: number }[][]) =>
  offsetInfinite({ queryKey: ['x'], fetch: async () => [], idOf: (r: { id: number }) => r.id })
    .getNextPageParam(pages[pages.length - 1]!, pages, 0, []);

test('a full page asks for the next offset, a short one ends', () => {
  expect(next([rows(0, PAGE_SIZE)])).toBe(PAGE_SIZE);
  expect(next([rows(0, PAGE_SIZE), rows(PAGE_SIZE, 3)])).toBeUndefined();
});

test('an older server that ignores offset is not asked forever', () => {
  expect(next([rows(0, 100), rows(0, 100)])).toBeUndefined();
});

test('room specialties: active ones and the saved one, procedures first, then by name', () => {
  const all = [
    { id: 1, name: 'B', kind: 'doctor', is_active: true },
    { id: 2, name: 'Z', kind: 'procedure', is_active: true },
    { id: 3, name: 'A', kind: 'lab', is_active: true },
    { id: 4, name: 'C', kind: 'doctor', is_active: false },
    { id: 5, name: 'D', kind: 'doctor', is_active: false },
  ];
  expect(roomSpecialties(all, 4).map((s) => s.id)).toEqual([2, 3, 1, 4]);
});
