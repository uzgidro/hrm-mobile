import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Text } from '@/ui';
import type { ChronoPerson } from '../utils/chrono';

export function PersonLine({ p, note, size = 34 }: { p?: ChronoPerson | null; note?: string | null; size?: number }) {
  const { t } = useTranslation();
  if (!p) return <Text tone="subtle">—</Text>;
  const sub = [p.position_name, p.branch_name].filter(Boolean).join(' · ');
  return (
    <View style={styles.person}>
      <Avatar name={p.legal_name ?? '?'} uri={p.photo_path} thumb={p.photo_thumb_path} size={size} />
      <View style={styles.flex}>
        <Text variant="label" numberOfLines={1} grow>
          {p.legal_name}
        </Text>
        {!!sub && (
          <Text variant="caption" tone="subtle" numberOfLines={1} grow>
            {sub}
          </Text>
        )}
        {!!note && (
          <Text variant="caption" tone="muted" numberOfLines={2}>
            {note}
          </Text>
        )}
      </View>
      {!!p.absence && <Badge label={t(`chrono.absence_${p.absence}`)} tone="warning" />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
