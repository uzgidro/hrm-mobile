// Where the blocks of the home screen stand. Pure — every branch is tested.
//
// Blocks flow in the order of the config, the designed one and the person's own alike. Cards
// share bento rows, the wide ones take a row of their own, page buttons stand in a grid, and
// two small cards that follow each other share one cell.
import type { SizeClass } from '@/utils/responsive';
import { DAY_BLOCKS, customOf, type HomeBlockKey } from './homeBlocks';

export interface HomeCell {
  /** Two keys — the small cards stand side by side in one cell. */
  keys: HomeBlockKey[];
}
export interface HomeSection {
  cells: HomeCell[];
  /** One full-width block, outside any bento row. */
  wide?: boolean;
  /** Page buttons, several in a row. */
  grid?: boolean;
  /** The leader's day data failed: draw one error state before this section. */
  dayError?: boolean;
}

/** A card of another feature that carries its own bottom margin. */
export const TOP_CARDS: readonly HomeBlockKey[] = ['trip'];
const WIDE: readonly HomeBlockKey[] = [...TOP_CARDS, 'quick', 'news'];
/** Have a small face; next to each other they make a pair. */
const SMALL: readonly HomeBlockKey[] = ['week', 'birthdays'];

export function homeLayout({
  keys,
  sizeClass,
  pairs = true,
  dayError = false,
}: {
  /** Blocks to draw, in order. */
  keys: readonly HomeBlockKey[];
  sizeClass: SizeClass;
  /** `false` — large text: two cards side by side would cut it. */
  pairs?: boolean;
  dayError?: boolean;
}): HomeSection[] {
  const out: HomeSection[] = [];
  let failed = false;
  for (const k of keys) {
    if (dayError && DAY_BLOCKS.includes(k)) {
      // One error in place of the blocks that share the failed requests (a counter that
      // silently reads 0 would lie); the other cards keep their own data.
      if (!failed) out.push({ dayError: true, wide: true, cells: [] });
      failed = true;
      continue;
    }
    const last = out[out.length - 1];
    const cell: HomeCell = { keys: [k] };
    if (customOf(k)?.kind === 'page') {
      if (last?.grid) last.cells.push(cell);
      else out.push({ grid: true, cells: [cell] });
      continue;
    }
    if (WIDE.includes(k) || (k === 'tiles' && sizeClass !== 'expanded')) {
      out.push({ wide: true, cells: [cell] });
      continue;
    }
    const prev = last && !last.wide && !last.grid ? last.cells[last.cells.length - 1] : undefined;
    if (pairs && prev && SMALL.includes(k) && prev.keys.length === 1 && SMALL.includes(prev.keys[0]!)) prev.keys.push(k);
    // On a phone every card is a section of its own, so each one waits for its turn on the screen.
    else if (!last || !prev || sizeClass === 'compact') out.push({ cells: [cell] });
    else last.cells.push(cell);
  }
  return out;
}
