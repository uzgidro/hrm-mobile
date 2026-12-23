// When the winter look is on. Month and day only, by the Tashkent date, so it comes back every
// year without a release. The dates are the ones agreed with the web version.
const TASHKENT_MS = 5 * 3_600_000;

function dayOf(now: Date): { year: number; md: number } {
  const d = new Date(now.getTime() + TASHKENT_MS);
  return { year: d.getUTCFullYear(), md: (d.getUTCMonth() + 1) * 100 + d.getUTCDate() };
}

/** 20 December to 10 January inclusive. */
export function isWinterSeason(now: Date): boolean {
  const { md } = dayOf(now);
  return md >= 1220 || md <= 110;
}

/** The year to wish for, 25 December to 5 January; `null` outside these days. */
export function newYearToWish(now: Date): number | null {
  const { year, md } = dayOf(now);
  if (md >= 1225) return year + 1;
  return md <= 105 ? year : null;
}

/** Whole days left to 1 January; 0 once it has come. */
export function daysToNewYear(now: Date): number {
  const { md } = dayOf(now);
  return md >= 1201 ? 1232 - md : 0;
}
