// Themed labeled text input used by the create/edit forms.
import type React from 'react';
import { View, StyleSheet, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '../theme/typography';
import { radii } from '../theme/tokens';
import { NO_WEB_OUTLINE } from '../theme/web';
import { PasswordInput } from '../ui/PasswordInput';

export function FormInput({
  label, value, onChangeText, placeholder, required, multiline, keyboardType, error, testID, secureTextEntry, inputRef, maxLength, onSelectionChange, onBlur,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  error?: string;
  testID?: string;
  /** Maxfiy qiymat (API kalit) — kiritilgani nuqtalar bilan ko'rinadi. */
  secureTextEntry?: boolean;
  /** Ichki TextInput'ga ref — xato bo'lsa maydonga fokus berish uchun. */
  inputRef?: React.Ref<TextInput>;
  /** Hard character limit of the field. */
  maxLength?: number;
  onSelectionChange?: TextInputProps['onSelectionChange'];
  onBlur?: TextInputProps['onBlur'];
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {label}{required && <Text style={styles.req}> *</Text>}
      </Text>
      {secureTextEntry ? (
        <PasswordInput
          inputRef={inputRef}
          invalid={!!error}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          maxLength={maxLength}
          onBlur={onBlur}
          autoComplete="off"
          accessibilityLabel={label}
          testID={testID}
        />
      ) : (
        <TextInput
          ref={inputRef}
          style={[styles.input, multiline && styles.multiline, !!error && styles.inputError]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          multiline={multiline}
          keyboardType={keyboardType}
          maxLength={maxLength}
          onSelectionChange={onSelectionChange}
          onBlur={onBlur}
          autoCapitalize="none"
          testID={testID}
        />
      )}
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    wrap: { marginBottom: 14 },
    label: { fontSize: 15, color: c.text, marginBottom: 7, marginHorizontal: 4, ...ff('800') },
    req: { color: c.error, ...ff('900') },
    input: {
      minHeight: 50, backgroundColor: c.field, borderWidth: 1, borderColor: c.fieldBorder,
      borderRadius: radii.md, paddingHorizontal: 16, paddingVertical: 12, fontSize: 17, color: c.text,
      ...NO_WEB_OUTLINE,
    },
    multiline: { minHeight: 96, textAlignVertical: 'top' },
    inputError: { borderColor: c.dangerMark },
    errorText: { fontSize: 15, color: c.error, marginTop: 6, marginHorizontal: 4, ...ff('700') },
  });
