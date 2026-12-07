// «Ko'rsatkich turlari» — the catalogue of corporate indicators (managers only): search, kind
// filter, activate / deactivate, create / edit form (with stakeholders) and delete.
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { foldText } from '@/utils/searchFold';
import { Badge, Button, Chip, EmptyState, ErrorState, LoadingView, SearchField, Text, Toggle } from '@/ui';
import { useUpdateCorporateIndicator } from '../api/mutations';
import { corporateIndicatorsQuery } from '../api/queries';
import type { CorporateIndicator } from '../types';
import { IndicatorSheet } from './IndicatorSheet';

export function CorporateCatalog() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const q = useQuery(corporateIndicatorsQuery());
  const update = useUpdateCorporateIndicator();
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<'' | 'main' | 'extra'>('');
  const [editing, setEditing] = useState<{ row: CorporateIndicator | null } | null>(null);

  const rows = useMemo(() => {
    const needle = foldText(search.trim());
    return (q.data ?? []).filter((r) => (!kind || r.kind === kind) && (!needle || foldText(r.name).includes(needle)));
  }, [q.data, search, kind]);

  const toggleActive = async (r: CorporateIndicator, is_active: boolean) => {
    try {
      await update.mutateAsync({ id: r.id, body: { is_active } });
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    }
  };

  if (q.isLoading) return <LoadingView />;
  if (q.isError && !q.data) return <ErrorState title={t('kpiCorp.loadError')} onRetry={() => void q.refetch()} />;

  const levelKey = { republic: 'levelRepublic', lower: 'levelLower', regional: 'levelRegional' } as const;
  return (
    <View style={styles.flex}>
      <FlatList
        testID="catalog-list"
        data={rows}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isFetching && !q.isLoading} onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          <View style={styles.header}>
            <SearchField value={search} onChangeText={setSearch} placeholder={t('kpiCorp.searchCatalog')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label={t('kpiCorp.kindAll')} selected={kind === ''} onPress={() => setKind('')} />
              <Chip label={t('kpiCorp.kindMain')} selected={kind === 'main'} onPress={() => setKind('main')} />
              <Chip label={t('kpiCorp.kindExtra')} selected={kind === 'extra'} onPress={() => setKind('extra')} />
            </ScrollView>
            <View style={styles.actions}>
              <Text variant="caption" tone="muted" style={styles.flex}>
                {t('kpiCorp.catalogTotal', { count: rows.length })}
              </Text>
              <Button testID="catalog-create" label={t('kpiCorp.create')} icon="plus" size="sm" onPress={() => setEditing({ row: null })} />
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyState title={t('kpiCorp.catalogEmpty')} />}
        renderItem={({ item: r }) => (
          <Pressable
            testID={`catalog-row-${r.id}`}
            onPress={() => setEditing({ row: r })}
            accessibilityRole="button"
            style={[styles.row, { backgroundColor: c.surface, borderColor: c.border }]}
          >
            <View style={styles.flex}>
              <Text variant="label" weight="700">
                {r.name}
              </Text>
              {!!r.applies_to && (
                <Text variant="caption" tone="subtle" numberOfLines={2}>
                  {r.applies_to}
                </Text>
              )}
              <Text variant="caption" tone="muted">
                {`${r.measure || '—'} · ${t(r.direction === 'L' ? 'kpiCorp.directionL' : 'kpiCorp.directionM')} · ${t(`kpiCorp.${levelKey[r.level]}` as const)}`}
              </Text>
              <View style={styles.badges}>
                <Badge label={t(r.kind === 'main' ? 'kpiCorp.kindMain' : 'kpiCorp.kindExtra')} tone={r.kind === 'main' ? 'brand' : 'neutral'} />
                <Badge label={t(r.source === 'ijro' ? 'kpiCorp.sourceIjro' : 'kpiCorp.sourceManual')} tone={r.source === 'ijro' ? 'info' : 'neutral'} />
                <Badge label={t(r.is_active ? 'kpiCorp.active' : 'kpiCorp.inactive')} tone={r.is_active ? 'success' : 'danger'} />
              </View>
            </View>
            <Toggle
              testID={`catalog-active-${r.id}`}
              value={r.is_active}
              onValueChange={(v) => void toggleActive(r, v)}
              accessibilityLabel={`${r.name} — ${t('kpiCorp.active')}`}
            />
          </Pressable>
        )}
      />
      {editing && <IndicatorSheet key={editing.row?.id ?? 'new'} row={editing.row} onClose={() => setEditing(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 10, paddingBottom: 10 },
  content: { paddingBottom: 40, gap: 8 },
  chips: { gap: 6 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radii.lg, borderWidth: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
});
