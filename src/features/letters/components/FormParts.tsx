import React from 'react';
import { View, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from '@/components/Icon';

// Labeled form section for the create-letter screen.
export function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}{required ? <Text style={styles.req}> *</Text> : null}</Text>
      {children}
    </View>
  );
}

// A tappable dropdown-style row that opens a PickerModal / DatePickerModal;
// shows a spinner while its option source is loading.
export function Selector({
  text, placeholder, loading, onPress, disabled,
}: {
  text?: string; placeholder: string; loading?: boolean; onPress: () => void;
  /** Read-only: the server would refuse the change anyway (e.g. the letter type
   *  of an existing document, which `update_letter` blocks for everyone but a
   *  master-admin). Dimmed and inert rather than hidden, so the current value
   *  stays visible. */
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <TouchableOpacity
      style={[styles.selector, disabled && styles.selectorDisabled]}
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled: !!disabled }}
      activeOpacity={0.8}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.textMuted} />
      ) : (
        <Text style={text ? styles.selectorText : styles.selectorPlaceholder} numberOfLines={1} grow>{text ?? placeholder}</Text>
      )}
      <Icon name="chevronRight" size={20} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    field: { marginTop: 16 },
    fieldLabel: { fontSize: 15, ...ff('800'), color: c.text, marginBottom: 8, marginLeft: 4 },
    req: { color: c.error },
    selectorDisabled: { opacity: 0.55 },
    selector: { flexDirection: 'row', alignItems: 'center', backgroundColor: c.field, borderRadius: 18, borderWidth: 1, borderColor: c.fieldBorder, paddingHorizontal: 14, paddingVertical: 13, gap: 8 },
    selectorText: { flex: 1, fontSize: 14, color: c.text, ...ff('700') },
    selectorPlaceholder: { flex: 1, fontSize: 14, color: c.textMuted, ...ff('700') },
  });
