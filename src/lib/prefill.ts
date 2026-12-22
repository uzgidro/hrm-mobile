// Create-form defaults, same rule as web: a field is filled only while it is empty
// or still holds what the pre-fill put there, so nothing the user chose is lost.

const isEmpty = (v: unknown) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

export const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Still holding the pre-filled value (and there was one). */
export const isPrefilled = (current: unknown, auto: unknown) => auto !== undefined && sameValue(current, auto);

export function prefillValue<T>(current: T, auto: T | undefined, next: T): { value: T; auto: T | undefined } {
  if (!isEmpty(current) && !isPrefilled(current, auto)) return { value: current, auto };
  return { value: next, auto: isEmpty(next) ? undefined : next };
}
