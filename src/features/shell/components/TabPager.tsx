// Tab navigator whose pages turn under the finger. The router is React Navigation's own tab
// router, so links, history and `navigate` work as with <Tabs>; only the view is ours:
// the pages lie side by side and a sideways swipe moves to the neighbouring VISIBLE tab.
//
// `pos` is the place on the strip of pages, `spot` the place of the mark in the tab bar.
// They move together under the finger; a press on a tab changes the page at once and only
// the mark travels.
import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { withLayoutContext } from 'expo-router';
import {
  TabRouter,
  useNavigationBuilder,
  type DefaultNavigatorOptions,
  type ParamListBase,
  type TabActionHelpers,
  type TabNavigationState,
  type TabRouterOptions,
} from 'expo-router/react-navigation';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { TabName } from '@/ui/shellStore';
import { swipeLock } from '@/ui/swipeLock';
import { swipeTurn } from '../utils/swipe';
import { touchScreen } from '../utils/touchScreen';

type PagerOptions = { title?: string };
type PagerEvents = { tabPress: { data: undefined; canPreventDefault: true } };

export type TabBarRenderProps = {
  active: string | undefined;
  /** Place of the mark: 0 is the first visible tab, 1.5 is half way from the second to the third. */
  spot: SharedValue<number>;
  onPress: (name: string) => void;
};

type Props = DefaultNavigatorOptions<ParamListBase, string | undefined, TabNavigationState<ParamListBase>, PagerOptions, PagerEvents, unknown> &
  TabRouterOptions & {
    /** Names of the tabs in the bar, in order. Other screens open without a neighbour. */
    visible: string[];
    renderBar: (props: TabBarRenderProps) => React.ReactNode;
  };

const SETTLE = { duration: 260, easing: Easing.out(Easing.cubic) };
/** Hidden pages keep their size (a scroll position would be lost) and stand outside the window. */
const AWAY = 40;

function PagerNavigator({ visible, renderBar, children, initialRouteName, backBehavior, screenOptions, screenListeners, screenLayout, id }: Props) {
  const { state, descriptors, navigation, NavigationContent } = useNavigationBuilder<
    TabNavigationState<ParamListBase>,
    TabRouterOptions,
    TabActionHelpers<ParamListBase>,
    PagerOptions,
    PagerEvents
  >(TabRouter, { id, initialRouteName, backBehavior, children, screenOptions, screenListeners, screenLayout } as never);

  const window = useWindowDimensions();
  const [width, setWidth] = useState(window.width);
  const still = useReducedMotion();
  const focused = state.routes[state.index];
  const index = visible.indexOf(focused.name);
  const [loaded, setLoaded] = useState<string[]>([focused.name]);
  if (!loaded.includes(focused.name)) setLoaded([...loaded, focused.name]);
  /** Pages on view while they move: the open one and its neighbour. */
  const [moving, setMoving] = useState<string[]>([]);

  const pos = useSharedValue(Math.max(0, index));
  const spot = useSharedValue(Math.max(0, index));
  const start = useSharedValue(0);
  const shown = useSharedValue(0);
  /** Tab a swipe is on its way to; -1 when none. */
  const settling = useSharedValue(-1);

  useEffect(() => {
    if (index < 0) return;
    // After a swipe the pages are already on their way to this one.
    if (settling.get() !== index) {
      pos.set(index);
      spot.set(still ? index : withTiming(index, SETTLE));
    }
    settling.set(-1);
  }, [index, pos, spot, still, settling]);

  const show = (i: number) => {
    const name = visible[i];
    if (!name) return;
    setMoving([focused.name, name]);
    setLoaded((l) => (l.includes(name) ? l : [...l, name]));
  };
  const turnTo = (i: number) => {
    const name = visible[i];
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    navigation.navigate(route.name, route.params as never);
  };
  const settled = () => setMoving([]);

  const last = visible.length - 1;
  const pan = Gesture.Pan()
    .enabled(index >= 0 && last > 0 && touchScreen())
    .activeOffsetX([-18, 18])
    .failOffsetY([-12, 12])
    .maxPointers(1)
    .onTouchesMove((_e, manager) => {
      if (swipeLock.get()) manager.fail();
    })
    .onStart((e) => {
      start.set(e.translationX);
      shown.set(0);
    })
    .onUpdate((e) => {
      const dx = e.translationX - start.get();
      const dir = dx < 0 ? 1 : -1;
      const next = index + dir;
      const open = next >= 0 && next <= last;
      if (open && shown.get() !== dir) {
        shown.set(dir);
        runOnJS(show)(next);
      }
      if (still) return;
      // Past the first and the last tab the page gives a little and comes back.
      const share = Math.max(-1, Math.min(1, -dx / width)) * (open ? 1 : 0.18);
      pos.set(index + share);
      spot.set(index + (open ? share : 0));
    })
    .onEnd((e) => {
      const turn = swipeTurn(e.translationX - start.get(), e.velocityX, width, index > 0, index < last);
      const target = index + turn;
      if (turn) {
        settling.set(target);
        runOnJS(turnTo)(target);
      }
      if (still) {
        pos.set(target);
        spot.set(target);
        runOnJS(settled)();
        return;
      }
      spot.set(withTiming(target, SETTLE));
      pos.set(
        withTiming(target, SETTLE, (done) => {
          if (done) runOnJS(settled)();
        }),
      );
    });

  const press = (name: string) => {
    const route = state.routes.find((r) => r.name === name);
    if (!route) return;
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (focused.key !== route.key && !event.defaultPrevented) navigation.navigate(route.name, route.params as never);
  };

  return (
    <NavigationContent>
      <GestureDetector gesture={pan} touchAction="pan-y">
        <View
          style={styles.pages}
          collapsable={false}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && w !== width) setWidth(w);
          }}
        >
          {state.routes.map((route) => {
            const name = route.name;
            const active = route.key === focused.key;
            if (!loaded.includes(name)) return null;
            return (
              <Page key={route.key} at={visible.indexOf(name)} pos={pos} width={width} active={active} shown={active || moving.includes(name)}>
                <TabName.Provider value={name}>{descriptors[route.key].render()}</TabName.Provider>
              </Page>
            );
          })}
        </View>
      </GestureDetector>
      {renderBar({ active: focused.name, spot, onPress: press })}
    </NavigationContent>
  );
}

function Page({
  at,
  pos,
  width,
  active,
  shown,
  children,
}: {
  at: number;
  pos: SharedValue<number>;
  width: number;
  active: boolean;
  shown: boolean;
  children: React.ReactNode;
}) {
  const style = useAnimatedStyle(() => {
    // A screen that is not in the bar (guests) lies over the strip.
    const place = at < 0 ? (active ? 0 : AWAY) : shown ? at - pos.value : AWAY;
    return { transform: [{ translateX: place * width }] };
  }, [at, active, shown, width]);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, style, !shown && Platform.OS === 'web' && styles.none, !active && styles.passive]}
      aria-hidden={!active}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pages: { flex: 1, overflow: 'hidden' },
  none: { display: 'none' },
  passive: { pointerEvents: 'none' },
});

export const TabPager = withLayoutContext<PagerOptions, typeof PagerNavigator, TabNavigationState<ParamListBase>, PagerEvents>(PagerNavigator);
