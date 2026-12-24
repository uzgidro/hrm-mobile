// Floating glass tab bar of phones: an icon and a word on every tab, a light spot under the
// open one that follows the finger, and beside the bar the round action of the open screen.
// Which tabs there are is decided by `visibleTabs`.
import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import Animated, { interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { barGlass } from '@/theme/tokens';
import { Icon } from '@/components/Icon';
import { Text } from '@/ui';
import { Blur } from '@/ui/Blur';
import { CountBadge } from '@/ui/CountBadge';
import { Edge } from '@/ui/Edge';
import { RoundAction } from '@/ui/Fab';
import { TAB_BAR_HEIGHT, tabBarBottom, useFabSlots } from '@/ui/shellStore';
import { TAB_META, type TabKey } from '@/utils/tabs';
import { useTextScale } from '@/store/textSizeStore';
import { useWinter } from '@/lib/useWinter';
import { SnowRim } from '@/ui/winter/SnowRim';
import { SnowSpot } from '@/ui/winter/SnowSpot';
import { tabLabelSize, tabWidths } from '@/utils/fitLabel';

const LABEL_SIZE = 11;
const PAD = 4;
/** Free room beside the outer labels: the round ends of the bar cut in, and in winter the snow lies higher there. */
const SIDE = 5;
const SNOW_SIDE = 13;
const SPOT_RADIUS = (TAB_BAR_HEIGHT - PAD * 2) / 2;

export function TabBar({
  visible,
  active,
  spot,
  onPress,
  badges,
}: {
  visible: TabKey[];
  active: string | undefined;
  /** Place of the light spot, in tabs. */
  spot: SharedValue<number>;
  onPress: (key: TabKey) => void;
  badges?: Partial<Record<TabKey, number>>;
}) {
  const { colors: c } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const textScale = useTextScale();
  const fab = useFabSlots((s) => (active ? s.slots[active] : undefined));
  const typing = useTyping();
  const winter = useWinter();
  const [barWidth, setBarWidth] = useState(0);
  const labels = visible.map((key) => t(TAB_META[key].labelKey));
  const side = winter ? SNOW_SIDE : SIDE;
  // The size on screen; `Text` multiplies by the person's text size, so that is taken out below.
  const labelSize = tabLabelSize(labels, barWidth - PAD * 2 - side * 4, LABEL_SIZE * Math.min(textScale, 1.2));
  const widths = tabWidths(labels, barWidth - PAD * 2, labelSize, side);
  const fontSize = labelSize / textScale;
  const places = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0));
  const layoutKey = widths.join();
  const mark = useAnimatedStyle(() => {
    if (widths.length < 2) return { left: PAD, width: widths[0] ?? 0 };
    const at = widths.map((_, i) => i);
    return { left: PAD + interpolate(spot.value, at, places), width: interpolate(spot.value, at, widths) };
  }, [layoutKey]);
  const bottom = tabBarBottom(insets.bottom);
  if (typing) return null;

  return (
    <View style={styles.dock}>
      <Edge side="bottom" height={bottom + TAB_BAR_HEIGHT + 26} />
      <View style={[styles.line, { paddingBottom: bottom }]}>
        <View accessibilityRole="tablist" onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)} style={[styles.bar, barGlass(c)]}>
          <Blur radius={TAB_BAR_HEIGHT / 2} />
          {barWidth > 0 && visible.includes(active as TabKey) && (
            <Animated.View style={[styles.spot, { backgroundColor: c.tabSpot }, mark]}>
              {winter && <SnowSpot radius={SPOT_RADIUS} />}
            </Animated.View>
          )}
          {visible.map((key, i) => {
            const meta = TAB_META[key];
            const focused = active === key;
            const badge = badges?.[key];
            const label = labels[i];
            const color = focused ? c.brandStrong : c.fg;
            return (
              <Pressable
                key={key}
                onPress={() => onPress(key)}
                testID={meta.testID}
                accessibilityRole="tab"
                accessibilityLabel={badge ? `${label}, ${badge}` : label}
                accessibilityState={{ selected: focused }}
                style={({ pressed }) => [styles.item, { flexGrow: widths[i] || 1 }, pressed && styles.pressed]}
              >
                <View>
                  <Icon name={meta.icon} size={25} color={color} />
                  {!!badge && badge > 0 && (
                    <View style={styles.badge}>
                      <CountBadge count={badge} />
                    </View>
                  )}
                </View>
                <Text
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                  style={[styles.label, { color, fontSize, lineHeight: Math.ceil(fontSize * 1.3) }]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
          {winter && <SnowRim width={barWidth} />}
        </View>
        {fab && <RoundAction {...fab} />}
      </View>
    </View>
  );
}

/** Android lifts the bar over the keyboard, onto the field being filled in. */
function useTyping(): boolean {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;
    const a = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const b = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return typing;
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, pointerEvents: 'box-none' },
  line: { flexDirection: 'row', justifyContent: 'center', gap: 10, paddingHorizontal: 16, pointerEvents: 'box-none' },
  bar: { flex: 1, maxWidth: 460, height: TAB_BAR_HEIGHT, borderRadius: TAB_BAR_HEIGHT / 2, padding: PAD, flexDirection: 'row' },
  spot: { position: 'absolute', top: PAD, bottom: PAD, borderRadius: SPOT_RADIUS },
  item: { flexBasis: 0, flexShrink: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', gap: 2 },
  pressed: { transform: [{ scale: 0.95 }] },
  label: { alignSelf: 'stretch', textAlign: 'center', fontWeight: '600', letterSpacing: 0 },
  badge: { position: 'absolute', top: -5, left: 15 },
});
