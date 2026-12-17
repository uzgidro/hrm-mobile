// A text of any length in a list: a few lines, then «To'liq ko'rish». A text that fits looks as it always did.
import React, { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text, type UIText } from '@/ui/Text';

/** Average width of a letter at the body size, and the paddings of a screen and its card. */
const LETTER = 7.5;
const PADDING = 64;
/**
 * More lines than `lines` at this screen width? An estimate on purpose: `onTextLayout` does not exist on the web and
 * reports the cut lines on iOS. Wrong by a line at worst, and then the whole text is shown.
 */
export function isLongText(text: string, lines: number, width: number): boolean {
  const perLine = Math.max(24, Math.floor((width - PADDING) / LETTER));
  return text.split('\n').reduce((n, part) => n + Math.max(1, Math.ceil(part.length / perLine)), 0) > lines;
}

export function MoreText({ text, label, lines = 2, testID, ...rest }: Pick<UIText, 'variant' | 'tone' | 'weight' | 'onPress'> & {
  text: string;
  /** «Tashxis» before the text. */
  label?: string;
  lines?: number;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const long = isLongText(label ? `${label}: ${text}` : text, lines, width);
  return (
    <View testID={testID}>
      <Text {...rest} numberOfLines={long && !open ? lines : undefined}>
        {!!label && <Text variant="label">{label}: </Text>}
        {text}
      </Text>
      {long && (
        <Pressable
          onPress={() => setOpen((v) => !v)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={styles.toggle}
          testID={testID ? `${testID}-more` : 'more-text'}
        >
          <Text variant="label" tone="link" weight="600">{t(open ? 'sanVisit.less' : 'sanVisit.more')}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ toggle: { alignSelf: 'flex-start', paddingVertical: 4 } });
