// Section title with an optional link («Hammasi»).
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.row}>
      <Text variant="heading" style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} accessibilityRole="link" hitSlop={10}>
          <Text variant="heading" tone="link">
            {actionLabel}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10, paddingHorizontal: 6 },
  title: { flex: 1 },
});
