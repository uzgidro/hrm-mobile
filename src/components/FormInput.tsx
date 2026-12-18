// Themed labeled text input used by the create/edit forms.
import React, { useState } from 'react';
import { Platform, View, StyleSheet, type KeyboardTypeOptions, type TextInputProps } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '../theme/typography';
import { NO_WEB_OUTLINE } from '../theme/web';

export function FormInput({
  label, value, onChangeText, placeholder, required, multiline, grow, keyboardType, error, testID, secureTextEntry, inputRef, maxLength, onSelectionChange, onBlur,
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  /**
   * A one-line field whose text wraps: as high as one line while short, growing with a long (spoken)
   * text so all of it stays readable. Like a one-line field it holds no line breaks.
   */
  grow?: boolean;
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
  const wraps = !!multiline || !!grow;
  // A phone grows a multiline field by itself; the browser build does not, so it is sized here.
  const [webHeight, setWebHeight] = useState<number | undefined>();
  const onWeb = Platform.OS === 'web' && wraps;
  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>
        {label}{required && <Text style={styles.req}> *</Text>}
      </Text>
      <TextInput
        ref={inputRef}
        style={[
          styles.input,
          multiline && styles.multiline,
          wraps && styles.wraps,
          onWeb && webHeight ? { height: Math.min(webHeight + 4, MAX_HEIGHT) } : null,
          !!error && styles.inputError,
        ]}
        value={value}
        onChangeText={grow ? (t) => onChangeText(t.replace(/\s*[\r\n]+\s*/g, ' ')) : onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        multiline={wraps}
        submitBehavior={grow ? 'blurAndSubmit' : undefined}
        onContentSizeChange={onWeb ? (e) => setWebHeight(Math.ceil(e.nativeEvent.contentSize.height)) : undefined}
        keyboardType={keyboardType}
        maxLength={maxLength}
        onSelectionChange={onSelectionChange}
        onBlur={onBlur}
        autoCapitalize="none"
        secureTextEntry={secureTextEntry}
        autoComplete={secureTextEntry ? 'off' : undefined}
        testID={testID}
      />
      {!!error && <Text style={styles.errorText}>{error}</Text>}
    </View>
  );
}

/** Tallest a wrapping field grows before it scrolls inside. */
const MAX_HEIGHT = 320;

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    wrap: { marginBottom: 14 },
    label: { fontSize: 13, color: c.textSecondary, marginBottom: 6, ...ff('800') },
    req: { color: c.error, ...ff('900') },
    input: {
      minHeight: 48, backgroundColor: c.inputBg, borderWidth: 2, borderColor: c.cardBorder,
      borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: c.text,
      ...NO_WEB_OUTLINE, ...ff('700'),
    },
    multiline: { minHeight: 96, textAlignVertical: 'top' },
    wraps: { maxHeight: MAX_HEIGHT, textAlignVertical: 'top' },
    inputError: { borderColor: c.error },
    errorText: { fontSize: 12, color: c.error, marginTop: 4, ...ff('700') },
  });
