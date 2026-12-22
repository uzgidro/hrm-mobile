// People side by side: photo or initials, name, one short line, optionally a tag. For «who
// waits for me», birthdays, a shift.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { Avatar } from './Avatar';
import { Badge } from './Badge';
import type { Tone } from './Chip';
import { Text } from './Text';

export type Person = {
  id: string | number;
  name: string;
  /** Short name under the photo; the first name of `name` by default. */
  short?: string;
  photo?: string | null;
  thumb?: string | null;
  sub?: string;
  tag?: { label: string; tone?: Tone };
  onPress?: () => void;
  testID?: string;
};

export function PeopleRow({ people, columns = 3, testID }: { people: Person[]; columns?: 2 | 3 | 4; testID?: string }) {
  const { colors: c } = useTheme();
  return (
    <View style={styles.row} testID={testID}>
      {people.map((p) => {
        const body = (
          <>
            <Avatar name={p.name} uri={p.photo} thumb={p.thumb} size={54} />
            <Text variant="label" weight="600" numberOfLines={2} style={styles.name}>
              {p.short ?? p.name}
            </Text>
            {!!p.sub && (
              <Text variant="caption" tone="muted" numberOfLines={2} style={styles.center}>
                {p.sub}
              </Text>
            )}
            {p.tag && (
              <View style={styles.tag}>
                <Badge label={p.tag.label} tone={p.tag.tone} />
              </View>
            )}
          </>
        );
        const box = [styles.item, { width: `${100 / columns}%` as const }];
        if (!p.onPress) {
          return (
            <View key={p.id} style={box} testID={p.testID}>
              {body}
            </View>
          );
        }
        return (
          <Pressable
            key={p.id}
            onPress={p.onPress}
            testID={p.testID}
            accessibilityRole="button"
            accessibilityLabel={[p.name, p.sub, p.tag?.label].filter(Boolean).join(', ')}
            style={({ pressed }) => [box, pressed && { backgroundColor: c.press }]}
          >
            {body}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 },
  item: { alignItems: 'center', paddingVertical: 8, paddingHorizontal: 2, borderRadius: 20 },
  name: { marginTop: 7, textAlign: 'center', lineHeight: 19 },
  center: { textAlign: 'center' },
  tag: { marginTop: 5 },
});
