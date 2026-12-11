// Whether the walk-through is open; started from the host, the menu entry and the page help.
import { create } from 'zustand';

export const useGuideWalk = create<{ open: boolean; show: () => void; hide: () => void }>((set) => ({
  open: false,
  show: () => set({ open: true }),
  hide: () => set({ open: false }),
}));
