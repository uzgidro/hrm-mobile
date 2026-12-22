// What the floating tab bar and the screens agree on: how much room the bar takes at the
// bottom, and the action of the screen in front, which the bar draws as a round button.
import { createContext, useContext } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import type { IconName } from '@/components/Icon';

export const TAB_BAR_HEIGHT = 62;
export const TAB_BAR_GAP = 10;

/** `true` under a tab whose floating bar covers the bottom of the screen (phones only). */
export const TabBarCovers = createContext(false);

/** Distance of the bar from the bottom edge: over the home indicator, never glued to the edge. */
export const tabBarBottom = (safeBottom: number): number => Math.max(safeBottom - 8, 12);

/** Room content must leave at the bottom so that its last line is never behind the bar. */
export function useBottomInset(): number {
  const covers = useContext(TabBarCovers);
  const { bottom } = useSafeAreaInsets();
  return covers ? tabBarBottom(bottom) + TAB_BAR_HEIGHT + TAB_BAR_GAP : bottom;
}

/** The same without the home indicator, for lists inside a SafeAreaView that already clears it. */
export function useTabBarInset(): number {
  const covers = useContext(TabBarCovers);
  const { bottom } = useSafeAreaInsets();
  return covers ? tabBarBottom(bottom) + TAB_BAR_HEIGHT + TAB_BAR_GAP : 0;
}

export type FabAction = { onPress: () => void; label: string; icon: IconName; testID?: string };

/** One slot per tab: a tab in the background keeps its own. */
export const useFabSlots = create<{ slots: Record<string, FabAction | undefined> }>(() => ({ slots: {} }));
export const setFabSlot = (tab: string, action: FabAction | undefined) =>
  useFabSlots.setState((s) => (s.slots[tab] === action ? s : { slots: { ...s.slots, [tab]: action } }));

/** Name of the tab this screen belongs to; `null` outside the tabs. */
export const TabName = createContext<string | null>(null);

/** Side rail of tablets: open with labels, or folded. `null` — the person has not chosen. */
const useRail = create<{ open: boolean | null }>(() => ({ open: null }));
export const RAIL_MARGIN = 12;
const RAIL_WIDTH = { open: 252, folded: 104 } as const;

export function useRailState(openByDefault: boolean): { open: boolean; width: number; toggle: () => void } {
  const open = useRail((s) => s.open) ?? openByDefault;
  return { open, width: RAIL_WIDTH[open ? 'open' : 'folded'], toggle: () => useRail.setState({ open: !open }) };
}
