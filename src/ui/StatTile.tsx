// Metric tile: label, one big number, a short line, and either an icon, a ring or small bars.
// `selected` marks a tile that works as a filter. Colour is for meaning only (`tone`).
import React, { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ThemeColorsOverride, useTheme } from '@/theme/ThemeProvider';
import { heroColors } from '@/theme/palettes';
import { heroGlass, radii, type ModuleTintKey } from '@/theme/tokens';
import { useCardLook } from '@/theme/CardLook';
import type { IconName } from '@/components/Icon';
import { useTextScale } from '@/store/textSizeStore';
import { cardGround } from './Card';
import { useGround } from './cardContext';
import { IconCircle, type CircleTone } from './IconCircle';
import { ProgressBar } from './ProgressBar';
import { Ring } from './Ring';
import { Text } from './Text';

export type TileTone = 'neutral' | 'warning' | 'danger';
export type TileSize = 'md' | 'sm' | 'row';

/** Largest number size at which `text` still fits `width` on one line. */
export function numberSize(text: string, width: number, max = 34, min = 17): number {
  // Digits of a bold system face are about 0.6 of the size, separators are narrower, letters («млн») wider.
  const units = Array.from(text).reduce((a, ch) => a + (/[\s.,:'’]/.test(ch) ? 0.3 : /\p{L}/u.test(ch) ? 0.78 : 0.62), 0);
  if (!units) return max;
  return Math.max(min, Math.min(max, Math.floor(width / units)));
}

/** Label size at which its longest word stays whole («Посещаемость» in a half-width tile). */
function labelSize(label: string, room: number, base: number, min: number): number {
  const chars = label.split(/[\s-]+/).reduce((m, w) => Math.max(m, Array.from(w).length), 0);
  const em = /[жшщюфмы]/i.test(label) ? 0.74 : /[а-яё]/i.test(label) ? 0.68 : 0.56;
  return room > 0 && chars ? Math.max(min, Math.min(base, Math.floor(room / (chars * em)))) : base;
}

export function StatTile({
  label,
  value,
  unit,
  sub,
  icon,
  tone = 'neutral',
  size = 'md',
  variant = 'glass',
  ring,
  bars,
  barsActive,
  progress,
  onPress,
  selected,
  labelLines = 2,
  subLines = 2,
  style,
  testID,
}: {
  label: string;
  value: string | number;
  /** Small word after the number: «ta», «kun», «soat». */
  unit?: string;
  sub?: string;
  icon?: IconName;
  /** Old API: the look has one accent, the key is not drawn. Use `tone` for a meaning. */
  tint?: ModuleTintKey;
  tone?: TileTone;
  /** `sm` — three in a row; `row` — a low tile, icon on the left and value over label. */
  size?: TileSize;
  /** `hero` — solid green; at most one on a screen, counting HeroCard. */
  variant?: 'glass' | 'hero';
  /** Share from 0 to 1, drawn as a ring with the percentage inside. */
  ring?: number;
  /** Small bars (a week); any scale, drawn relative to the largest. */
  bars?: number[];
  /** Index of the highlighted bar; the last one by default. */
  barsActive?: number;
  /** Share from 0 to 1 as a thin line. */
  progress?: number;
  onPress?: () => void;
  selected?: boolean;
  labelLines?: number;
  subLines?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const on = useGround();
  const { radius, ground } = useCardLook();
  const [width, setWidth] = useState(0);
  const hero = variant === 'hero';
  // An older server may leave the figure out.
  const text = value === undefined || value === null ? '—' : String(value);
  const textScale = useTextScale();
  const room = width > 0 ? width - 28 - (ring !== undefined ? 60 : 0) - (unit ? unit.length * 9 + 4 : 0) : 118;
  const base = size === 'sm' ? 13 : 15;
  const extra = textScale > 1.1 ? 1 : 0;
  const beside = !!icon && ring === undefined && size !== 'sm';
  const words = width > 0 ? width - 31 : 0;
  const least = 11 / textScale;
  // Three tiles in a row on a phone: a long word would break beside the icon, so the icon gives way.
  const showIcon = beside && (words === 0 || labelSize(label, (words - 42) / textScale, base, 0) >= least);
  const headRoom = words > 0 ? words - (showIcon ? 42 : 0) : 0;
  const fitted = labelSize(label, headRoom / textScale, base, least);
  const px = numberSize(text, room / textScale, size === 'sm' ? 24 : 34);
  const circle: CircleTone = tone === 'neutral' ? 'solid' : tone;
  const toneColor = tone === 'warning' ? c.warningMark : tone === 'danger' ? c.dangerMark : undefined;

  const number = (
    <View style={styles.value}>
      <Text variant="number" numberOfLines={1} style={size === 'row' ? styles.rowNumber : { fontSize: px, lineHeight: px + 5 }}>
        {text}
      </Text>
      {!!unit && <Text variant="heading">{unit}</Text>}
    </View>
  );
  const body =
    size === 'row' ? (
      <View style={styles.row}>
        {icon && <IconCircle icon={icon} tone={circle} />}
        <View style={styles.flex}>
          {number}
          <Text variant="label" weight="400" tone="muted" numberOfLines={labelLines}>
            {label}
          </Text>
        </View>
      </View>
    ) : (
      <>
        <View style={styles.head}>
          <Text variant={size === 'sm' ? 'caption' : 'label'} weight="600" tone="muted" numberOfLines={labelLines + extra} style={[styles.flex, fitted < base && { fontSize: fitted }]}>
            {label}
          </Text>
          {showIcon && icon && <IconCircle icon={icon} tone={circle} size={34} />}
        </View>
        <View style={styles.foot}>
          <View style={styles.flex}>
            {number}
            {!!sub && (
              <Text variant={size === 'sm' ? 'caption' : 'label'} weight="400" tone="muted" numberOfLines={subLines + extra}>
                {sub}
              </Text>
            )}
          </View>
          {ring !== undefined && (
            <Ring value={ring} size={54} stroke={7} color={toneColor}>
              <Text variant="caption" weight="600" maxFontSizeMultiplier={1} style={styles.ringText}>{`${Math.round(ring * 100)}%`}</Text>
            </Ring>
          )}
        </View>
        {!!bars?.length && <MiniBars values={bars} active={barsActive ?? bars.length - 1} />}
        {progress !== undefined && <ProgressBar value={progress} color={toneColor} height={6} />}
      </>
    );

  const box: StyleProp<ViewStyle> = [
    hero ? heroGlass(c) : cardGround(c, on),
    !hero && ground ? { backgroundColor: ground } : null,
    styles.tile,
    size === 'sm' && styles.small,
    size === 'row' && styles.low,
    radius !== undefined && { borderRadius: radius },
    selected && { outlineWidth: 2, outlineColor: c.brandStrong, outlineStyle: 'solid' },
  ];
  const inner = hero ? <ThemeColorsOverride colors={heroColors(c)}>{body}</ThemeColorsOverride> : body;
  const measure = (e: { nativeEvent: { layout: { width: number } } }) => setWidth(Math.round(e.nativeEvent.layout.width));

  if (!onPress) {
    return (
      <View testID={testID} style={style}>
        <View style={box} onLayout={measure}>
          {inner}
        </View>
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityState={selected === undefined ? undefined : { selected }}
      accessibilityLabel={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
      style={style}
    >
      {({ pressed }) => (
        <View style={[box, pressed && styles.pressed]} onLayout={measure}>
          {inner}
        </View>
      )}
    </Pressable>
  );
}

/** Decoration next to a number that says the same: hidden from a screen reader. */
export function MiniBars({ values, active, height = 52 }: { values: number[]; active?: number; height?: number }) {
  const { colors: c } = useTheme();
  const max = Math.max(...values, 0) || 1;
  return (
    <View style={[styles.bars, { height }]} aria-hidden importantForAccessibility="no-hide-descendants">
      {values.map((v, i) => (
        <View
          key={i}
          style={[styles.bar, { height: Math.max(4, (Math.max(0, v) / max) * height), backgroundColor: i === active ? c.mark : c.markSoft }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  // flexGrow: tiles of one row share the height of the tallest.
  tile: { flexGrow: 1, justifyContent: 'space-between', gap: 10, paddingVertical: 14, paddingLeft: 16, paddingRight: 14, minHeight: 128 },
  small: { minHeight: 96, paddingVertical: 12, paddingLeft: 13, paddingRight: 10, borderRadius: radii.lg, gap: 6 },
  low: { minHeight: 76, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowNumber: { fontSize: 20, lineHeight: 25, letterSpacing: -0.5 },
  flex: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  foot: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 4 },
  ringText: { letterSpacing: -0.3 },
  bars: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 },
  bar: { flex: 1, maxWidth: 20, borderRadius: 7 },
  pressed: { transform: [{ scale: 0.98 }] },
});
