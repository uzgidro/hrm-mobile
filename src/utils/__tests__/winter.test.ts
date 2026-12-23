import { daysToNewYear, isWinterSeason, newYearToWish } from '../winter';

const at = (iso: string) => new Date(iso);

describe('winter look dates', () => {
  it.each([
    ['2026-12-19T18:59:00Z', false], // 23:59 in Tashkent
    ['2026-12-19T19:00:00Z', true],
    ['2027-01-10T18:59:00Z', true],
    ['2027-01-10T19:00:00Z', false],
    ['2027-07-01T00:00:00Z', false],
  ])('%s → season %s', (iso, on) => expect(isWinterSeason(at(iso))).toBe(on));

  it.each([
    ['2026-12-24T10:00:00Z', null],
    ['2026-12-25T10:00:00Z', 2027],
    ['2026-12-31T19:30:00Z', 2027], // already 1 January in Tashkent
    ['2027-01-05T10:00:00Z', 2027],
    ['2027-01-06T10:00:00Z', null],
    ['2027-12-28T10:00:00Z', 2028],
  ])('%s → wish for %s', (iso, year) => expect(newYearToWish(at(iso))).toBe(year));

  it('counts the days left', () => {
    expect(['2026-12-25T10:00:00Z', '2026-12-31T10:00:00Z', '2026-12-31T19:00:00Z'].map((x) => daysToNewYear(at(x)))).toEqual([7, 1, 0]);
  });
});
