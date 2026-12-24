// Forma tanlov maydoni: yorliq + tanlangan qiymat (yoki placeholder) + strelka.
// Bosilganda chaqiruvchi o'z tanlagichini (PickerModal / DatePicker / Sheet) ochadi.
import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';
import { Text } from './Text';

export function SelectField({
  label,
  value,
  placeholder,
  onPress,
  icon = 'chevronDown',
  error,
  disabled = false,
  style,
  testID,
}: {
  label: string;
  value?: string | null;
  placeholder?: string;
  onPress: () => void;
  icon?: IconName;
  error?: string | null;
  disabled?: boolean;
  /** Outer spacing, for a form whose other fields bring their own. */
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  return (
    <View style={[styles.wrap, style]}>
      <Text variant="label" weight="600" style={styles.label}>
        {label}
      </Text>
      <Pressable
        testID={testID}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={value ? `${label}: ${value}` : label}
        accessibilityState={{ disabled }}
        style={({ pressed }) => [
          styles.box,
          { backgroundColor: c.field, borderColor: error ? c.dangerMark : c.fieldBorder },
          pressed && { borderColor: c.ring },
          disabled && { opacity: 0.6 },
        ]}
      >
        <Text variant="body" tone={value ? 'fg' : 'subtle'} numberOfLines={1} style={styles.value}>
          {value || placeholder || ''}
        </Text>
        <Icon name={icon} size={18} color={c.fg} />
      </Pressable>
      {!!error && (
        <Text variant="label" weight="600" tone="danger" style={styles.label}>
          {error}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 7 },
  label: { marginHorizontal: 4 },
  box: {
    minHeight: 50,
    borderRadius: radii.md,
    borderWidth: 1,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  value: { flex: 1 },
});
