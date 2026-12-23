// List row, 62 high: picture, title with a second line, a value or status, chevron. Inside
// GroupedList it is a row of the group; `pressable` makes it a glass card of its own.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { useTextScale } from '@/store/textSizeStore';
import { Icon } from '@/components/Icon';
import { cardGround } from './Card';
import { useGround } from './cardContext';
import { CountBadge } from './CountBadge';
import { useGrouped } from './GroupedList';
import { Text } from './Text';

/** Room a title needs for the longest usual word of a name. */
const TEXT_MIN = 130;

export function ListRow({
  title,
  subtitle,
  subtitleLines = 1,
  left,
  right,
  onPress,
  pressable = false,
  badge,
  chevron,
  below,
  titleAddon,
  titleLines = 1,
  selected,
  testID,
}: {
  title: string;
  subtitle?: string;
  subtitleLines?: number;
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  pressable?: boolean;
  badge?: number;
  chevron?: boolean;
  /** Sarlavha ostidagi qo'shimcha qator (masalan, telefonda status nishonlari — `right` ism joyini yemasin). */
  below?: React.ReactNode;
  /** Sarlavha yonidagi kichik belgi (masalan, majburiy «*») — sarlavha qisqarganda ham ko'rinib turadi. */
  titleAddon?: React.ReactNode;
  /** Lines the title may take; more than one for sentences, where a cut title loses its meaning. */
  titleLines?: number;
  /** One of several answers: a check mark on the chosen row, no chevron. */
  selected?: boolean;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const on = useGround();
  const grouped = useGrouped();
  const scale = useTextScale();
  const content = (pressed: boolean) => (
    <View
      style={[
        styles.row,
        grouped && styles.grouped,
        pressable && !grouped && [cardGround(c, on), styles.own],
        pressed && { backgroundColor: c.press },
      ]}
    >
      {left}
      {/* A wide status goes under the text rather than squeeze it into a narrow column. */}
      <View style={styles.wrap}>
      <View style={[styles.text, { flexBasis: TEXT_MIN * Math.min(scale, 1.25) }]}>
        {titleAddon ? (
          <View style={styles.titleLine}>
            <Text variant="heading" numberOfLines={1} grow style={styles.titleShrink}>
              {title}
            </Text>
            {titleAddon}
          </View>
        ) : (
          <Text variant="heading" numberOfLines={titleLines} grow>
            {title}
          </Text>
        )}
        {subtitle ? (
          <Text variant="label" weight="400" tone="muted" numberOfLines={subtitleLines} grow>
            {subtitle}
          </Text>
        ) : null}
        {below}
      </View>
      {right}
      </View>
      {!!badge && badge > 0 && <CountBadge count={badge} />}
      {selected && <Icon name="check" size={20} color={c.brandStrong} />}
      {(chevron ?? ((pressable || grouped) && !!onPress && selected === undefined)) && <Icon name="chevronRight" size={16} color={c.chevron} />}
    </View>
  );

  if (!onPress) return <View testID={testID}>{content(false)}</View>;
  return (
    <Pressable onPress={onPress} testID={testID} accessibilityRole={selected === undefined ? 'button' : 'radio'} accessibilityState={selected === undefined ? undefined : { checked: selected }} accessibilityLabel={title}>
      {({ pressed }) => content(pressed)}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62, paddingVertical: 9 },
  grouped: { paddingHorizontal: 14 },
  own: { paddingHorizontal: 14, borderRadius: radii.lg },
  wrap: { flex: 1, minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 },
  text: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  titleShrink: { flexShrink: 1, minWidth: 0 },
});
