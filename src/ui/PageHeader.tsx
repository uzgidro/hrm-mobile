// Page title with its subtitle, back and actions. Inside a scrolled Screen the title is large
// and scrolls away, the buttons float (headerStore); over a list it is one fixed row. The root
// of a tab has no back: the tab bar or the side rail is the navigation there.
import React, { createContext, useContext, useEffect, useLayoutEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsTabRoot } from '@/components/TabRoot';
import { HEADER_BAR, HeaderSlotContext } from './headerStore';
import { IconButton } from './IconButton';
import { Text } from './Text';

/**
 * A module may hand the root a small component that every PageHeader draws before its own `right` (the sanatorium
 * puts its page help there). It renders nothing on pages that are not the module's.
 */
export const PageHeaderAccessory = createContext<React.ComponentType | null>(null);

export function PageHeader({ title, subtitle, scope, right }: {
  title: string;
  subtitle?: string;
  /** What the page is limited to, under the title: the branch chip. */
  scope?: React.ReactNode;
  right?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const tabRoot = useIsTabRoot();
  const Accessory = useContext(PageHeaderAccessory);
  const slot = useContext(HeaderSlotContext);
  // A page opened by a redirect (the guest's home screen) has nowhere to go back to.
  const canBack = !tabRoot && (router.canGoBack?.() ?? true);
  const floats = canBack && !!slot;
  const actions = (
    <>
      {Accessory ? <Accessory /> : null}
      {right}
    </>
  );
  // On every render: `right` closes over the page's state.
  useLayoutEffect(() => {
    if (floats) slot.set({ title, right: actions, onBack: () => router.back() });
  });
  useEffect(() => (floats ? () => slot.set(null) : undefined), [floats, slot]);

  const sub = !!subtitle && (
    <Text variant="label" weight="400" tone="muted" style={styles.sub}>
      {subtitle}
    </Text>
  );
  if (floats) {
    return (
      <View style={styles.large}>
        <Text variant="display" accessibilityRole="header" style={styles.inner}>
          {title}
        </Text>
        {sub}
        {scope}
      </View>
    );
  }
  return (
    <View style={[styles.row, tabRoot && styles.rootRow]}>
      {canBack && <IconButton icon="chevronLeft" accessibilityLabel={t('common.back')} onPress={() => router.back()} />}
      <View style={styles.titleBox}>
        <Text variant={canBack ? 'title' : 'display'} accessibilityRole="header">
          {title}
        </Text>
        {sub}
        {scope}
      </View>
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  large: { paddingTop: HEADER_BAR + 4, paddingBottom: 14, paddingHorizontal: 4 },
  inner: { fontSize: 28, lineHeight: 34 },
  sub: { marginTop: 3 },
  // Many actions go to a line of their own: beside them the title would break letter by letter.
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingTop: 6, paddingBottom: 12, minHeight: 62 },
  rootRow: { paddingTop: 10, paddingHorizontal: 4, paddingBottom: 14 },
  titleBox: { flexGrow: 1, flexShrink: 1, flexBasis: 150 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
