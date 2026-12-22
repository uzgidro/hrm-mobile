import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { glass } from '@/theme/tokens';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { goBackOr } from '@/lib/goBack';
import { ScreenHeader } from '@/components/ScreenHeader';

// Small presentational pieces of the decree detail screen, split out so the
// screen file stays composition-only. Styles are colocated here.

export function DetailHeader({ embedded = false }: { embedded?: boolean } = {}) {
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const title = t('orders.detailTitle');
  // A split-view pane has nowhere to go back to.
  if (embedded) return <Text style={styles.headerTitle}>{title}</Text>;
  return <ScreenHeader title={title} onBack={() => goBackOr('/documents?seg=orders')} />;
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export function KV({ k, v }: { k: string; v: string }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.kvRow}>
      <Text style={styles.kvKey}>{k}</Text>
      <Text style={styles.kvVal}>{v}</Text>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    headerTitle: { fontSize: 22, ...ff('900'), color: c.text, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 },

    section: { ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginBottom: 12 },
    sectionTitle: { fontSize: 15, ...ff('800'), color: c.textMuted, marginBottom: 10 },

    kvRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: 12 },
    kvKey: { fontSize: 13, color: c.textMuted, flex: 1, ...ff('700') },
    kvVal: { fontSize: 13, color: c.text, ...ff('700'), flex: 2, textAlign: 'right' },
  });
