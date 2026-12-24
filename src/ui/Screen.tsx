// Screen shell. The wallpaper is behind it (drawn by the navigator), so it has no ground of
// its own. A scrolled screen runs under the status bar and fades there; the title scrolls
// away with the page while back and the actions stay (see headerStore).
import React, { useState, useSyncExternalStore } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { Extrapolation, interpolate, runOnJS, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets, type Edge as SafeEdge } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { createHeaderSlot, HeaderSlotContext, type HeaderSlot } from './headerStore';
import { Edge } from './Edge';
import { IconButton } from './IconButton';
import { useBottomInset } from './shellStore';
import { WEB_PAN_Y } from './webText';
import { Text } from './Text';

export const SCREEN_GUTTER = 16;
export const SCREEN_MAX_WIDTH = 1280;
const SCROLL_REPORT_MS = 100;

export function Screen({
  children,
  scroll = true,
  refreshing = false,
  onRefresh,
  padded = true,
  edges = ['top'],
  maxWidth = SCREEN_MAX_WIDTH,
  groundTop,
  persistTaps = false,
  gap,
  onScroll,
  testID,
}: {
  children: React.ReactNode;
  scroll?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  edges?: SafeEdge[];
  maxWidth?: number;
  /** A colour of the person's choice that fades down over the wallpaper. */
  groundTop?: string | null;
  /** Buttons work at the first touch while the keyboard is open (a form with a hold-to-talk button needs it). */
  persistTaps?: boolean;
  /** Space between the blocks put straight on the page. */
  gap?: number;
  /** Scroll offset while a scrolled screen moves, at most every 100 ms and once more when it stops. */
  onScroll?: (y: number) => void;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottom = useBottomInset();
  const [slot] = useState(createHeaderSlot);
  const scrollY = useSharedValue(0);
  const reportedAt = useSharedValue(0);
  const report = (y: number) => onScroll?.(y);
  const reports = !!onScroll;
  const settle = (e: { contentOffset: { y: number } }) => {
    'worklet';
    if (reports) runOnJS(report)(e.contentOffset.y);
  };
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollY.value = e.contentOffset.y;
      if (!reports) return;
      const now = Date.now();
      if (now - reportedAt.value < SCROLL_REPORT_MS) return;
      reportedAt.value = now;
      runOnJS(report)(e.contentOffset.y);
    },
    onEndDrag: settle,
    onMomentumEnd: settle,
  });
  // Width is relative to the container (100% + maxWidth): beside the side rail the window is
  // wider than the screen and content sized by it slid under the rail.
  const inner = [styles.inner, padded && styles.padded, { width: '100%' as const, maxWidth }, gap !== undefined && { gap }];
  const ground = groundTop ? (
    <LinearGradient testID="screen-ground" colors={[groundTop, `${groundTop}00`]} locations={[0, 0.6]} style={[StyleSheet.absoluteFill, styles.ground]} />
  ) : null;

  if (!scroll) {
    return (
      <SafeAreaView edges={edges} style={styles.root} testID={testID}>
        {ground}
        <View style={[inner, styles.fill]}>{children}</View>
      </SafeAreaView>
    );
  }
  const top = edges.includes('top') ? insets.top : 0;
  return (
    <SafeAreaView edges={edges.filter((e) => e !== 'top' && e !== 'bottom')} style={styles.root} testID={testID}>
      {ground}
      <HeaderSlotContext.Provider value={slot}>
        <Animated.ScrollView
          onScroll={scrollHandler}
          style={WEB_PAN_Y}
          scrollEventThrottle={16}
          contentContainerStyle={[styles.scroll, { paddingTop: top, paddingBottom: bottom + 24 }]}
          keyboardShouldPersistTaps={persistTaps ? 'handled' : 'never'}
          showsVerticalScrollIndicator={false}
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} progressViewOffset={top} tintColor={c.brandStrong} colors={[c.brand]} />
            ) : undefined
          }
        >
          <View style={inner}>{children}</View>
        </Animated.ScrollView>
      </HeaderSlotContext.Provider>
      <HeaderBar slot={slot} top={top} scrollY={scrollY} />
    </SafeAreaView>
  );
}

function HeaderBar({ slot, top, scrollY }: { slot: HeaderSlot; top: number; scrollY: SharedValue<number> }) {
  const { t } = useTranslation();
  const content = useSyncExternalStore(slot.subscribe, slot.get, slot.get);
  const edge = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 24], [0, 1], Extrapolation.CLAMP) }));
  const mini = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [30, 52], [0, 1], Extrapolation.CLAMP) }));
  if (!content) {
    return top > 0 ? (
      <Animated.View style={[styles.bar, styles.through, edge]}>
        <Edge side="top" height={top + 14} />
      </Animated.View>
    ) : null;
  }
  return (
    <View style={[styles.bar, { height: top + 60 }]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.through, edge]}>
        <Edge side="top" height={top + 72} />
      </Animated.View>
      <View style={[styles.row, { top: top + 6 }]}>
        <IconButton icon="chevronLeft" accessibilityLabel={t('common.back')} onPress={content.onBack} />
        <Animated.View style={[styles.mini, mini]} aria-hidden importantForAccessibility="no-hide-descendants">
          <Text variant="heading" numberOfLines={1}>
            {content.title}
          </Text>
        </Animated.View>
        <View style={styles.right}>{content.right}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  ground: { pointerEvents: 'none' },
  scroll: { alignItems: 'center' },
  inner: { alignSelf: 'center' },
  padded: { paddingHorizontal: SCREEN_GUTTER },
  fill: { flex: 1 },
  bar: { position: 'absolute', top: 0, left: 0, right: 0, pointerEvents: 'box-none' },
  through: { pointerEvents: 'none' },
  row: { position: 'absolute', left: 12, right: 12, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, pointerEvents: 'box-none' },
  mini: { flex: 1, minWidth: 0, alignItems: 'center', pointerEvents: 'none' },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 44, flexShrink: 1, justifyContent: 'flex-end' },
});
