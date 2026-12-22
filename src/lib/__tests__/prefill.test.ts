import { isPrefilled, prefillValue } from '../prefill';

it('fills an empty field and remembers what it put there', () => {
  expect(prefillValue<number | null>(null, undefined, 4)).toEqual({ value: 4, auto: 4 });
  expect(prefillValue<number[]>([], undefined, [])).toEqual({ value: [], auto: undefined });
});

it('never overwrites what the user chose', () => {
  expect(prefillValue('mening matnim', 'andoza', 'yangi')).toEqual({ value: 'mening matnim', auto: 'andoza' });
});

it('swaps an untouched value for the new default', () => {
  expect(prefillValue([1], [1], [2])).toEqual({ value: [2], auto: [2] });
  expect(prefillValue('andoza', 'andoza', '')).toEqual({ value: '', auto: undefined });
  expect(isPrefilled('', undefined)).toBe(false);
});
