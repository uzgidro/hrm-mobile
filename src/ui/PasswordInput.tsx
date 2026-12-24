// Password field with an eye inside it. The eye keeps the text, the focus and the keyboard;
// every secret in the app goes through this one input.
import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { NO_WEB_OUTLINE } from '@/theme/web';
import { Icon } from '@/components/Icon';
import { TextInput } from './scaled';

/** A browser moves the caret to the start when the field changes its type. */
function keepCaret() {
  if (Platform.OS !== 'web') return;
  const el = document.activeElement as HTMLInputElement | null;
  const at = el?.selectionStart;
  if (typeof at === 'number') requestAnimationFrame(() => requestAnimationFrame(() => el?.setSelectionRange?.(at, at)));
}

export function PasswordInput({
  invalid = false,
  style,
  onFocus,
  onBlur,
  visible,
  onVisibleChange,
  inputRef,
  testID,
  ...rest
}: Omit<TextInputProps, 'style' | 'secureTextEntry'> & {
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
  /** Controlled visibility: one switch for several fields, or a mascot that peeks. */
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
  inputRef?: React.Ref<TextInput>;
}) {
  const { colors: c } = useTheme();
  const { t } = useTranslation();
  const [own, setOwn] = useState(false);
  const [focused, setFocused] = useState(false);
  const shown = visible ?? own;
  const toggle = () => {
    keepCaret();
    onVisibleChange?.(!shown);
    if (visible === undefined) setOwn(!shown);
  };
  return (
    <View
      style={[styles.box, { backgroundColor: c.field, borderColor: invalid ? c.dangerMark : focused ? c.ring : c.fieldBorder }, style]}
    >
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        spellCheck={false}
        placeholderTextColor={c.fgMuted}
        {...rest}
        ref={inputRef}
        testID={testID}
        secureTextEntry={!shown}
        actionSecret
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[styles.input, { color: c.fg }, NO_WEB_OUTLINE]}
      />
      <Pressable
        onPress={toggle}
        // In a browser the press would take the focus from the field.
        {...({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object)}
        testID={testID ? `${testID}-eye` : undefined}
        accessibilityRole="button"
        accessibilityLabel={t(shown ? 'common.hidePassword' : 'common.showPassword')}
        style={({ pressed }) => [styles.eye, pressed && styles.pressed]}
      >
        <Icon name={shown ? 'eyeOff' : 'eye'} size={24} color={c.fg} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 50, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: radii.md, paddingLeft: 16 },
  input: { flex: 1, minWidth: 0, minHeight: 48, fontSize: 17, paddingVertical: 0 },
  eye: { width: 50, height: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
