// Fill of the icon circles on filter tiles. The look has one colour, green; amber and red
// are kept for tiles that mean "needs attention" and "refused". White icons read on all of them.
export type Tone = { fill: string; lip: string };

const same = (fill: string): Tone => ({ fill, lip: fill });

export const TONES: readonly Tone[] = [
  same('#0A6440'),
  same('#0A6440'),
  same('#8A5000'),
  same('#0A6440'),
  same('#A32018'),
  same('#8A5000'),
];

/** Tone for the n-th tile of a section; `shift` staggers sections so neighbours differ. */
export function toneAt(n: number, shift = 0): Tone {
  const len = TONES.length;
  return TONES[(((n + shift) % len) + len) % len];
}
