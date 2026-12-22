import React from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from '@/components/Icon';
import { goBackOr } from '@/lib/goBack';

// Small presentational pieces of the decree detail screen, split out so the
// screen file stays composition-only. Styles are colocated here.

export function DetailHeader({ embedded = false }: { embedded?: boolean } = {}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  return (
    <View style={styles.header}>
      {embedded ? (
        <View style={styles.backBtn} />
      ) : (
        <TouchableOpacity onPress={() => goBackOr('/documents?seg=orders')} style={styles.backBtn}>
          <Icon name="chevronLeft" size={24} color={colors.text} />
        </TouchableOpacity>
      )}
      <Text style={styles.headerTitle}>{t('orders.detailTitle')}</Text>
      <View style={{ width: 40 }} />
    </View>
  );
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
    header: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder,
    },
    backBtn: { width: 40, height: 40, justifyContent: 'center' },
    headerTitle: { fontSize: 17, ...ff('800'), color: c.text },

    section: { ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginBottom: 12 },
    sectionTitle: { fontSize: 12, ...ff('900'), color: c.textMuted, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 },

    kvRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, gap: 12 },
    kvKey: { fontSize: 13, color: c.textMuted, flex: 1, ...ff('700') },
    kvVal: { fontSize: 13, color: c.text, ...ff('700'), flex: 2, textAlign: 'right' },
  });
