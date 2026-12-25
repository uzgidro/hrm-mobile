// Search box: a 46 high pill with the lens on the left and «clear» on the right.
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { TextInput } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { NO_WEB_OUTLINE } from '@/theme/web';
import { Icon } from '@/components/Icon';
import { trackTyped } from '@/services/actionLog/events';

export function SearchField({
  value,
  onChangeText,
  placeholder,
  autoFocus,
  onSubmit,
  testID,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  /** Enter / «search» key (a hardware scanner types the code and presses Enter). */
  onSubmit?: () => void;
  testID?: string;
}) {
  const { colors: c } = useTheme();
  const { t } = useTranslation();
  // The browser's own focus frame is off (NO_WEB_OUTLINE): the whole pill shows the focus.
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={[styles.box, { backgroundColor: c.field, borderColor: focused ? c.ring : 'transparent' }]}>
      <Icon name="search" size={20} color={c.fg} />
      <TextInput
        value={value}
        onChangeText={(v) => {
          trackTyped(v);
          onChangeText(v);
        }}
        placeholder={placeholder}
        placeholderTextColor={c.fgSubtle}
        autoFocus={autoFocus}
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        maxFontSizeMultiplier={1.3}
        testID={testID}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, { color: c.fg }, NO_WEB_OUTLINE]}
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} accessibilityRole="button" accessibilityLabel={t('common.clear')} hitSlop={14}>
          <Icon name="close" size={16} color={c.fgSubtle} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    paddingHorizontal: 14,
  },
  // `minWidth: 0`: a browser's input is as wide as twenty letters and pushed the icon out.
  input: { flex: 1, minWidth: 0, fontSize: 17, paddingVertical: 0 },
});
