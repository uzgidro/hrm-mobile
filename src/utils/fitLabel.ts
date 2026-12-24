// Yozuv o'lchami — eng uzun SO'Z kenglikka sig'adigan qilib. Ruscha yorliqlar
// («Посещаемость», «Интерактивные», «Техподдержка») bitta so'zning o'zi tab /
// plitka kengligidan uzun: numberOfLines bilan ular «Посещаемо…» bo'lib kesilardi
// yoki so'z o'rtasidan bo'linardi («Интерактивн|ые»). Matn (v2 so'zlari) o'zgarmaydi —
// faqat shrift kichrayadi. Hisob taxminiy (o'rtacha harf kengligi `em` × o'lcham),
// shuning uchun web'da ham ishlaydi (RN-web'da `adjustsFontSizeToFit` yo'q).

/** Eng uzun so'zdagi belgilar soni (bo'sh joy / chiziqcha bo'yicha). */
export function longestWord(label: string): number {
  return label.split(/[\s -]+/).reduce((m, w) => Math.max(m, [...w].length), 0);
}

/**
 * `width` (px) ga eng uzun so'z sig'adigan shrift o'lchami: `base` dan katta emas,
 * `min` dan kichik emas, 0.5 px qadam bilan. Kenglik hali o'lchanmagan (0) — `base`.
 */
export function fitLabelFontSize(
  label: string,
  width: number,
  { base, min, em = 0.7 }: { base: number; min: number; em?: number },
): number {
  const chars = longestWord(label);
  if (width <= 0 || chars === 0) return base;
  const fit = Math.floor((width / (chars * em)) * 2) / 2;
  return Math.max(min, Math.min(base, fit));
}

/** One size for every label of a bar: the largest up to `max` at which they all fit side by side. */
export function tabLabelSize(labels: string[], total: number, max: number, min = 8.5, em = 0.66): number {
  const chars = labels.reduce((n, l) => n + [...l].length, 0);
  if (chars === 0 || total <= 0) return max;
  const fit = Math.floor(((total - labels.length * 4) / (chars * em)) * 4) / 4;
  return Math.max(min, Math.min(max, fit));
}

/**
 * Widths of the tabs of one bar. Equal while every label fits its share at `size`; otherwise a
 * long word («Посещаемость») takes room from the short ones, so all labels keep one size.
 * `side` is kept free on both sides of the outer labels, where the end of the bar cuts in.
 */
export function tabWidths(labels: string[], total: number, size: number, side = 0, em = 0.66): number[] {
  const n = labels.length;
  if (n === 0 || total <= 0) return labels.map(() => 0);
  const need = labels.map((l, i) => [...l].length * size * em + 4 + (i === 0 || i === n - 1 ? side * 2 : 0));
  const sum = need.reduce((a, b) => a + b, 0);
  if (sum > total || need.every((w) => w <= total / n)) return need.map(() => total / n);
  // Words wider than the common width keep what they need; the rest is shared equally.
  let level = total / n;
  for (let i = 0; i < n; i += 1) {
    const wide = need.filter((w) => w > level);
    level = (total - wide.reduce((a, b) => a + b, 0)) / Math.max(1, n - wide.length);
  }
  return need.map((w) => Math.max(w, level));
}
