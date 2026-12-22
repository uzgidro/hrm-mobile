// The one solid green card of a screen: its most important number or state, with progress as a
// ring or a bar, up to three small figures and up to three actions.
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { useLargeText } from '@/store/textSizeStore';
import type { IconName } from '@/components/Icon';
import { Button } from './Button';
import { Card } from './Card';
import { IconCircle } from './IconCircle';
import { ProgressBar } from './ProgressBar';
import { Ring } from './Ring';
import { Text } from './Text';

export type HeroAction = { label: string; onPress: () => void; icon?: IconName; loading?: boolean; disabled?: boolean; testID?: string };

export function HeroCard({
  label,
  value,
  unit,
  title,
  sub,
  ring,
  bar,
  cols,
  icon,
  aside,
  actions,
  children,
  onPress,
  style,
  testID,
}: {
  /** Small line above the number: what it is. */
  label?: string;
  value?: string | number;
  unit?: string;
  /** A state in words, when there is no number («Ishdasiz»). */
  title?: string;
  sub?: string;
  /** Share from 0 to 1; `text` stands inside the ring. */
  ring?: { value: number; text?: string; sub?: string };
  /** Share from 0 to 1 with a caption at each end. */
  bar?: { value: number; start?: string; end?: string };
  /** Up to three figures under a hairline. */
  cols?: { value: string | number; label: string }[];
  icon?: IconName;
  /** In place of the icon: a mascot, an avatar. */
  aside?: React.ReactNode;
  /** Up to three. With actions the card itself is not a button. */
  actions?: HeroAction[];
  children?: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <Card
      variant="hero"
      padded={false}
      onPress={actions?.length ? undefined : onPress}
      accessibilityLabel={[label, value !== undefined ? `${value}${unit ? ` ${unit}` : ''}` : null, title, sub].filter(Boolean).join('. ')}
      style={[styles.card, style]}
      testID={testID}
    >
      <View style={styles.top}>
        <View style={styles.flex}>
          {!!label && (
            <Text variant="label" weight="600">
              {label}
            </Text>
          )}
          {value !== undefined && (
            <View style={styles.value}>
              <Text variant="number" style={String(value).length > 9 ? styles.numberLong : styles.number}>
                {String(value)}
              </Text>
              {!!unit && <Text variant="heading" style={styles.unit}>{unit}</Text>}
            </View>
          )}
          {!!title && <Text variant="title">{title}</Text>}
          {!!sub && (
            <Text variant="label" weight="400" style={styles.sub}>
              {sub}
            </Text>
          )}
        </View>
        {ring ? (
          <Ring value={ring.value} size={ring.text || ring.sub ? 112 : 84}>
            {!!ring.text && <Text variant="title">{ring.text}</Text>}
            {!!ring.sub && <Text variant="caption" weight="600">{ring.sub}</Text>}
          </Ring>
        ) : (
          (aside ?? (icon ? <IconCircle icon={icon} size={58} /> : null))
        )}
      </View>
      {bar && (
        <View style={styles.bar}>
          <ProgressBar value={bar.value} height={8} />
          {(bar.start || bar.end) && (
            <View style={styles.ends}>
              <Text variant="caption" weight="600">{bar.start}</Text>
              <Text variant="caption" weight="600">{bar.end}</Text>
            </View>
          )}
        </View>
      )}
      {!!cols?.length && <Cols cols={cols} />}
      {children}
      {!!actions?.length && (
        <View style={styles.actions}>
          {actions.map((a) => (
            <Button key={a.label} variant="white" {...a} style={styles.action} />
          ))}
        </View>
      )}
    </Card>
  );
}

function Cols({ cols }: { cols: { value: string | number; label: string }[] }) {
  const { colors: c } = useTheme();
  const line = { borderColor: c.border };
  // Large text: a third of the card is too narrow for a word, so each pair takes a line.
  if (useLargeText()) {
    return (
      <View style={[styles.lines, line]}>
        {cols.slice(0, 3).map((x) => (
          <View key={x.label} style={styles.lineRow}>
            <Text variant="caption" weight="600" style={styles.flex}>
              {x.label}
            </Text>
            <Text variant="heading" style={styles.colValue}>
              {String(x.value)}
            </Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.cols, line]}>
      {cols.slice(0, 3).map((x, i) => (
        <View key={x.label} style={[styles.col, i > 0 && [styles.colNext, line]]}>
          <Text variant="heading" style={styles.colValue} numberOfLines={1}>
            {String(x.value)}
          </Text>
          <Text variant="caption" weight="600">
            {x.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 20, paddingVertical: 18 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flex: { flex: 1, minWidth: 0 },
  value: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 5, marginTop: 4 },
  number: { fontSize: 40, lineHeight: 45, letterSpacing: -1.4 },
  numberLong: { fontSize: 26, lineHeight: 31, letterSpacing: -0.8 },
  unit: { fontSize: 20, lineHeight: 26 },
  sub: { marginTop: 5 },
  bar: { marginTop: 14 },
  ends: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, marginTop: 7 },
  cols: { flexDirection: 'row', marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  lines: { gap: 6, marginTop: 14, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  lineRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  col: { flex: 1, minWidth: 0 },
  colNext: { paddingLeft: 12, borderLeftWidth: StyleSheet.hairlineWidth },
  colValue: { fontSize: 20, lineHeight: 25, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
  action: { flexGrow: 1, flexBasis: '30%' },
});
