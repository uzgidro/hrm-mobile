import { canOpenPerson } from '../authStore';

describe('canOpenPerson (branch setting «hamkasb rasmlari»)', () => {
  it('opens anyone when /me sends no list', () => {
    expect(canOpenPerson(undefined, 5)).toBe(true);
    expect(canOpenPerson(null, 5)).toBe(true);
  });

  it('opens only self and direct reports when a list is sent', () => {
    expect(canOpenPerson([1, 2], 1)).toBe(true);
    expect(canOpenPerson([1, 2], 2)).toBe(true);
    expect(canOpenPerson([1, 2], 3)).toBe(false);
    expect(canOpenPerson([1], null)).toBe(false);
  });
});
