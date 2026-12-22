// Rows in one glass group with hairlines between them. Children are ListRow (or anything as
// wide as the group); the line starts at the text, not under the picture.
import React, { createContext, useContext } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from './Card';
import { Text } from './Text';

const Grouped = createContext(false);
/** A row in a group brings its own side padding. */
export const useGrouped = (): boolean => useContext(Grouped);

export function GroupedList({
  title,
  more,
  aside,
  empty,
  children,
  inset = 70,
  style,
  testID,
}: {
  title?: string;
  /** Link on the right of the title: «Hammasi». */
  more?: { label: string; onPress: () => void };
  /** Short text on the right of the title when there is no link: «3 ta». */
  aside?: string;
  /** Shown when there are no rows. */
  empty?: string;
  children?: React.ReactNode;
  /** Where hairlines start: 70 with a 44 picture, 16 without one. */
  inset?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <Card padded={false} style={[styles.group, style]} testID={testID}>
      {!!title && (
        <View style={styles.head}>
          <Text variant="heading" accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          {more ? (
            <Pressable onPress={more.onPress} accessibilityRole="link" accessibilityLabel={`${title}: ${more.label}`} hitSlop={12}>
              <Text variant="heading" tone="link">
                {more.label}
              </Text>
            </Pressable>
          ) : aside ? (
            <Text variant="label" weight="600" tone="muted">
              {aside}
            </Text>
          ) : null}
        </View>
      )}
      <Grouped.Provider value>
        {rows.map((row, i) => (
          <React.Fragment key={(row as React.ReactElement).key ?? i}>
            {i > 0 && <View style={[styles.line, { marginLeft: inset, backgroundColor: c.border }]} />}
            {row}
          </React.Fragment>
        ))}
      </Grouped.Provider>
      {!rows.length && !!empty && (
        <Text variant="label" weight="400" tone="muted" style={styles.empty}>
          {empty}
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  group: { overflow: 'hidden', paddingVertical: 5 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 16 },
  title: { flex: 1, minWidth: 0 },
  line: { height: StyleSheet.hairlineWidth },
  empty: { paddingHorizontal: 16, paddingBottom: 12 },
});
