// Shapes shared with the New Year look of web v2 (`src/season`): change them together.
/** A snowed fir, 58 wide and 92 high, its foot at 0,0. */
export const FIR =
  'M0 -92L15 -62Q8 -64 6 -62L22 -36Q13 -39 9 -36L29 -7Q0 0 -29 -7L-9 -36Q-13 -39 -22 -36L-6 -62Q-8 -64 -15 -62Z';
export const FIR_SNOW =
  'M0 -92L8 -76Q3 -79 0 -75Q-3 -79 -8 -76ZM-15 -62Q-8 -72 0 -66Q8 -72 15 -62Q6 -66 0 -60Q-6 -66 -15 -62ZM-22 -36Q-12 -48 0 -40Q12 -48 22 -36Q9 -42 0 -34Q-9 -42 -22 -36Z';

export const STAR =
  'M0 -326L6.8 -308.4L25.7 -307.3L11 -295.4L15.9 -277.2L0 -287.4L-15.9 -277.2L-11 -295.4L-25.7 -307.3L-6.8 -308.4Z';
export const TIERS = [
  { side: 'M0 -176L112 -22', from: 'M112 -22', hem: 'Q92 -28 84 -16Q66 -26 52 -12Q34 -24 18 -10Q0 -22 -18 -10Q-34 -24 -52 -12Q-66 -26 -84 -16Q-92 -28 -112 -22' },
  { side: 'M0 -240L86 -92', from: 'M86 -92', hem: 'Q68 -100 58 -86Q42 -98 28 -83Q14 -95 0 -82Q-14 -95 -28 -83Q-42 -98 -58 -86Q-68 -100 -86 -92' },
  { side: 'M0 -300L60 -158', from: 'M60 -158', hem: 'Q46 -166 36 -152Q22 -164 12 -149Q0 -160 -12 -149Q-22 -164 -36 -152Q-46 -166 -60 -158' },
];
/** x, y, radius, index in `winterInk().lights`. Fewer and larger than on web: the tree is small here. */
export const BAUBLES: readonly (readonly [number, number, number, number])[] = [
  [-10, -252, 9, 0], [-28, -190, 11, 3], [22, -182, 10, 1], [-50, -124, 12, 1], [2, -128, 11, 0], [50, -112, 11, 4],
  [-74, -52, 13, 0], [-26, -58, 12, 3], [24, -52, 12, 1], [74, -44, 12, 4],
];

export const SWAG = 176;
/** x, y, tilt; the colour is the index. */
export const BULBS: readonly (readonly [number, number, number])[] = [[14, 5.4, 14], [51, 12.2, 7], [88, 14.5, 0], [125, 12.2, -7], [162, 5.4, -14]];
export const BULB = 'M0 2.2C3.6 2.2 4.4 6.4 3.2 9C2.4 11 0.9 12.6 0 13.4C-0.9 12.6 -2.4 11 -3.2 9C-4.4 6.4 -3.6 2.2 0 2.2Z';
