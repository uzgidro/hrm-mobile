import { discountLines, parseDiscountInput, pctText, startMoveRange } from '../stayDiscount';

const t = (k: string, o?: Record<string, unknown>) => `${k}|${JSON.stringify(o ?? {})}`;

describe('discountLines', () => {
  it('is empty without price_lines or discounts', () => {
    expect(discountLines(undefined, t)).toEqual([]);
    expect(discountLines({ gross: '100', total: '100', discounts: [] }, t)).toEqual([]);
  });
  it('lists gross then one line per discount', () => {
    const rows = discountLines({
      gross: '1000000.00', total: '800000.00',
      discounts: [
        { kind: 'child', percent: '10.00', amount: '-100000.00', reason: null },
        { kind: 'manual', percent: '10.00', amount: '-100000.00', reason: 'VIP' },
      ],
    }, t);
    expect(rows.map((r) => r.amount)).toEqual(['1000000.00', '-100000.00', '-100000.00']);
    expect(rows[1]!.label).toContain('discountChild');
    expect(rows[1]!.label).toContain('"percent":"10"');
    expect(rows[2]!.label).toContain('"reason":"VIP"');
  });
});

describe('parseDiscountInput', () => {
  it('requires a reason above 0 and rejects out-of-range', () => {
    expect(parseDiscountInput('10', '').error).toBe('reasonRequired');
    expect(parseDiscountInput('101', 'x').error).toBe('percentRange');
    expect(parseDiscountInput('abc', 'x').error).toBe('percentRange');
    expect(parseDiscountInput('12,5', ' VIP ')).toEqual({ percent: '12.50', reason: 'VIP', error: null });
  });
  it('percent 0 clears the reason', () => {
    expect(parseDiscountInput('0', 'old')).toEqual({ percent: '0.00', reason: '', error: null });
    expect(parseDiscountInput('', '')).toEqual({ percent: '0.00', reason: '', error: null });
  });
  it('trims the percent text', () => {
    expect(pctText('12.50')).toBe('12.5');
    expect(pctText('0.00')).toBe('0');
  });
});

describe('startMoveRange', () => {
  it('is (planned_from, check-in day]', () => {
    expect(startMoveRange('2026-12-01', '2026-12-03T09:00:00')).toEqual({ min: '2026-12-02', max: '2026-12-03' });
  });
  it('is null when nothing is left to move or not checked in', () => {
    expect(startMoveRange('2026-12-03', '2026-12-03T09:00:00')).toBeNull();
    expect(startMoveRange('2026-12-01', null)).toBeNull();
  });
});
