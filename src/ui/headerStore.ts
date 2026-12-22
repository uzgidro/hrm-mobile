// A page title lives in the scrolled content; its buttons stay on screen. PageHeader hands
// them to the Screen above it through this store, so only the bar re-renders, not the page.
import { createContext, type ReactNode } from 'react';

export type HeaderBarContent = { title: string; onBack: () => void; right: ReactNode };

export type HeaderSlot = {
  set: (content: HeaderBarContent | null) => void;
  get: () => HeaderBarContent | null;
  subscribe: (fn: () => void) => () => void;
};

export function createHeaderSlot(): HeaderSlot {
  let content: HeaderBarContent | null = null;
  const listeners = new Set<() => void>();
  return {
    set: (next) => {
      content = next;
      listeners.forEach((fn) => fn());
    },
    get: () => content,
    subscribe: (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
  };
}

/** `null` — the screen does not scroll as a whole: the header draws its own fixed row. */
export const HeaderSlotContext = createContext<HeaderSlot | null>(null);

/** Height of the floating bar with its gap: the title starts under it. */
export const HEADER_BAR = 56;
