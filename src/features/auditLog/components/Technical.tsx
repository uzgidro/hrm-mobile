// What only a programmer reads (codes, addresses, raw data), folded away under one line.
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Icon } from '@/components/Icon';
import { Text } from '@/ui';

export const MONO = Platform.select({ ios: 'Menlo', default: 'monospace' });

export function Technical({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Pressable
        testID="technical-toggle"
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={styles.head}
      >
        <Text variant="label" tone="muted" weight="700">
          {t('auditLog.technical')}
        </Text>
        <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} color={c.fgMuted} />
      </Pressable>
      {open && children}
    </View>
  );
}

export function RawBox({ text, testID }: { text: string; testID?: string }) {
  const { colors: c } = useTheme();
  return (
    <ScrollView style={[styles.code, { backgroundColor: c.surface2, borderColor: c.border }]} nestedScrollEnabled>
      <Text variant="caption" tone="muted" selectable style={styles.mono} testID={testID}>
        {text}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  code: { maxHeight: 240, borderRadius: radii.sm, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  mono: { fontFamily: MONO },
});
