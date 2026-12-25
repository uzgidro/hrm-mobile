// The journal's search box. What is typed lives here, so a keystroke redraws only the box; the list
// hears of it after a pause and from two characters on.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { SearchField, Text } from '@/ui';

export const SEARCH_PAUSE_MS = 400;

export function JournalSearch({
  initial,
  onSearch,
  placeholder,
  busy,
}: {
  initial: string;
  onSearch: (v: string) => void;
  placeholder: string;
  /** The list is still being fetched. */
  busy: boolean;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [text, setText] = useState(initial);
  const sent = useRef(initial);
  const report = useRef(onSearch);
  useEffect(() => {
    report.current = onSearch;
  });
  const query = text.trim().length >= 2 ? text.trim() : '';
  // From the first keystroke that will change the list until the answer is on screen.
  const [applied, setApplied] = useState(initial);
  const searching = query !== applied || (!!query && busy);
  useEffect(() => {
    if (query === sent.current) return;
    const timer = setTimeout(() => {
      sent.current = query;
      setApplied(query);
      report.current(query);
    }, SEARCH_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query]);
  return (
    <View style={styles.wrap}>
      <SearchField value={text} onChangeText={setText} placeholder={placeholder} />
      {searching && (
        <View style={styles.busy} testID="journal-searching" accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={c.brandStrong} />
          <Text variant="label" tone="muted">
            {t('auditLog.searching')}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 6 },
});
