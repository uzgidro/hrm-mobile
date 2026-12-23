// Horizontal filter-chip strip. A bare horizontal `ScrollView` placed in a
// column flex parent keeps ScrollView's default `flexGrow: 1`, so with two
// strips above an empty list each one swallowed a third of the screen (the
// chips floated apart with huge gaps — user screenshot 2026-09-14). Pinning
// the outer style to its content height keeps the strip one row tall.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { SCREEN_GUTTER } from '@/ui/Screen';

export function ChipScroll({ children, contentContainerStyle, bleed, testID }: {
  children: ReactNode;
  contentContainerStyle?: StyleProp<ViewStyle>;
  /** Inside a padded `Screen`: the row runs to the edges of the screen, the first chip stays on the gutter. */
  bleed?: boolean;
  testID?: string;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.strip, bleed && styles.bleed]}
      contentContainerStyle={[bleed && styles.bleedRow, contentContainerStyle]}
      keyboardShouldPersistTaps="handled"
      testID={testID}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { flexGrow: 0, flexShrink: 0 },
  bleed: { marginHorizontal: -SCREEN_GUTTER },
  bleedRow: { flexDirection: 'row', gap: 8, paddingHorizontal: SCREEN_GUTTER },
});
