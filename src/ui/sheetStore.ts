// How many Sheets are open right now. Overlays that must never cover another window (the sanatorium offer) wait for 0.
import { create } from 'zustand';

export const useOpenSheets = create<{ count: number }>(() => ({ count: 0 }));
export const sheetOpened = () => useOpenSheets.setState((s) => ({ count: s.count + 1 }));
export const sheetClosed = () => useOpenSheets.setState((s) => ({ count: Math.max(0, s.count - 1) }));
