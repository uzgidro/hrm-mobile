import { bankPath } from '../winter/SnowFolk';

it('the bank of snow reaches from edge to edge at any width of the page', () => {
  for (const w of [288, 358, 700, 1100]) {
    const d = bankPath(w);
    expect(d).not.toMatch(/NaN|Infinity/);
    const xs = (d.match(/-?[\d.]+/g) ?? []).map(Number).filter((_, i) => i % 2 === 0);
    expect(Math.min(...xs)).toBe(-2);
    expect(Math.max(...xs)).toBe(w + 2);
  }
});
