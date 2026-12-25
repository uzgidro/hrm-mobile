// One finger down and up is one CLICK; a finger that moved was scrolling, not pressing. The target
// is read when the finger goes DOWN: the press handler may already have left the screen by «up».
import { Dimensions } from 'react-native';
import { currentPage, notePress, track } from './queue';
import { isSensitive } from './sensitive';
import { resolvePress, type Fiber, type Pressed } from './resolve';

export const MOVE_LIMIT = 10;
const PRIVATE_EVERY_MS = 60_000;

type Down = { x: number; y: number; moved: boolean; pressed: Pressed; page: { path: string; title: string } };

const downs = new Map<number, Down>();
const privateSeen = new Map<string, number>();
/** A touch inside a Modal reaches both the modal's boundary and the root one. */
const handled = new Set<string>();

export function once(key: string): boolean {
  if (handled.has(key)) return false;
  handled.add(key);
  if (handled.size > 40) handled.delete(handled.values().next().value!);
  return true;
}

export function pressStart(id: number, x: number, y: number, fiber: Fiber | null): void {
  try {
    downs.set(id, { x, y, moved: false, pressed: resolvePress(fiber), page: { ...currentPage() } });
  } catch {
    downs.delete(id);
  }
}

export function pressMove(id: number, x: number, y: number): void {
  const d = downs.get(id);
  if (d && Math.hypot(x - d.x, y - d.y) > MOVE_LIMIT) d.moved = true;
}

export function pressCancel(id: number): void {
  downs.delete(id);
}

export function pressEnd(id: number, x: number, y: number): void {
  pressMove(id, x, y);
  const d = downs.get(id);
  downs.delete(id);
  if (!d || d.moved) return;
  const { pressed } = d;
  if (pressed.private) {
    // Key by key would spell out the PIN: say once that the screen was used, nothing more.
    const now = Date.now();
    if (now - (privateSeen.get(pressed.private) ?? 0) < PRIVATE_EVERY_MS) return;
    privateSeen.set(pressed.private, now);
    track('CLICK', { page: d.page, target: pressed.private, data: { kind: 'other' } });
    return;
  }
  const hidden = !!pressed.choice && isSensitive(d.page.path);
  const { width, height } = Dimensions.get('window');
  notePress(hidden ? undefined : pressed.target, pressed.kind);
  track('CLICK', {
    page: d.page,
    target: hidden ? undefined : pressed.target,
    place: pressed.place,
    data: {
      kind: pressed.kind,
      x: Math.round(d.x),
      y: Math.round(d.y),
      vw: Math.round(width),
      vh: Math.round(height),
      ...(pressed.checked === undefined || hidden ? {} : { checked: pressed.checked }),
    },
  });
}

/** Tests only. */
export function __resetPresses(): void {
  downs.clear();
  privateSeen.clear();
  handled.clear();
}
