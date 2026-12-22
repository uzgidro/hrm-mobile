import type { HomeBlockKey } from '../homeBlocks';
import { homeLayout, type HomeSection } from '../homeLayout';

/** `[a]` — a row of its own, `#` — page buttons, `a+b` — a pair, `!` — the day-data error. */
const draw = (sections: HomeSection[]) =>
  sections.map((s) => {
    const cells = s.cells.map((c) => c.keys.join('+')).join(' ');
    return (s.dayError ? '!' : '') + (s.grid ? '#' : '') + (s.wide && cells ? `[${cells}]` : cells);
  });
const lay = (keys: HomeBlockKey[], sizeClass: 'compact' | 'medium' | 'expanded', more: { pairs?: boolean; dayError?: boolean } = {}) =>
  draw(homeLayout({ keys, sizeClass, ...more }));

const DAY: HomeBlockKey[] = ['trip', 'hero', 'desk', 'quick', 'week', 'birthdays', 'today', 'news'];

it('a phone: every card in its own section, in order', () =>
  expect(lay(DAY, 'compact')).toEqual(['[trip]', 'hero', 'desk', '[quick]', 'week+birthdays', 'today', '[news]']));
it('a tablet: cards share rows between the wide ones', () =>
  expect(lay(DAY, 'medium')).toEqual(['[trip]', 'hero desk', '[quick]', 'week+birthdays today', '[news]']));

describe('pairs', () => {
  it('only neighbours, two at most, not with large text', () => {
    expect(lay(['week', 'today', 'birthdays'], 'compact')).toEqual(['week', 'today', 'birthdays']);
    expect(lay(['birthdays', 'week'], 'compact')).toEqual(['birthdays+week']);
    expect(lay(['week', 'birthdays'], 'compact', { pairs: false })).toEqual(['week', 'birthdays']);
    expect(lay(['week', 'birthdays'], 'medium', { pairs: false })).toEqual(['week birthdays']);
  });
});

it('the four figures take a row until the screen is wide', () => {
  expect(lay(['live', 'tiles', 'status'], 'medium')).toEqual(['live', '[tiles]', 'status']);
  expect(lay(['live', 'tiles', 'status'], 'expanded')).toEqual(['live tiles status']);
});
it('page buttons that follow each other share a grid', () =>
  expect(lay(['hero', 'page:kpi', 'page:news', 'week', 'page:orders'], 'compact')).toEqual([
    'hero', '#page:kpi page:news', 'week', '#page:orders',
  ]));
it('nothing → no sections', () => expect(lay([], 'compact')).toEqual([]));

it('day data failed: one error where the first of its blocks stood, the other cards stay', () => {
  expect(lay(['birthdays', 'tiles', 'live', 'composition', 'status'], 'medium', { dayError: true })).toEqual([
    'birthdays', '!', 'composition',
  ]);
  expect(lay(['birthdays', 'composition'], 'medium', { dayError: true })).toEqual(['birthdays composition']);
});
