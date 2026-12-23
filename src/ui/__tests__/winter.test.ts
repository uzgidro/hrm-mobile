import { RIM_MIN, rimPath, rimX } from '../winter/SnowRim';

it('the snow keeps its corners at any width of the menu', () => {
  for (const w of [RIM_MIN, 252, 358, 460]) {
    expect([rimX(-3, w), rimX(361, w)]).toEqual([-3, w + 3]);
    expect(rimX(90, w)).toBeLessThanOrEqual(rimX(268, w));
    expect(rimPath(w)).not.toMatch(/NaN|Infinity/);
  }
});
