// «Filiallar kesimi» — the document's own table (branches x indicators) as a phone-friendly drill:
// by branch (every indicator of a branch) or by indicator (every branch of an indicator with the
// company total «Jamiyat bo'yicha»). Each cell line opens the value form, which respects the
// per-cell rights (can_plan / can_fact / auto / closed).
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { UseQueryResult } from '@tanstack/react-query';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Icon } from '@/components/Icon';
import { Badge, Chip, EmptyState, ErrorState, LoadingView, SearchField, Segmented, Text, Toggle } from '@/ui';
import { filterMatrix, fmt, fmtPercent, groupByBranch, resultTone, type ListRow } from '../utils';
import type { CorporateGrid, CorporateIndicator } from '../types';
import { useToneColor } from './shared';

type Mode = 'branch' | 'indicator';
type Kind = '' | 'main' | 'extra';

function CellLine({ row, onPress, title }: { row: ListRow; onPress: () => void; title: string }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const tone = useToneColor();
  return (
    <Pressable testID={`cell-${row.id}`} onPress={onPress} style={[styles.cell, { borderTopColor: c.border }]} accessibilityRole="button">
      <View style={styles.flex}>
        <Text variant="label" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="caption" tone="muted">
          {`${t('kpiCorp.plan')}: ${fmt(row.plan)} · ${t('kpiCorp.fact')}: ${fmt(row.fact)}`}
        </Text>
      </View>
      {(row.status === 'D' || row.auto) && <Icon name="lock" size={13} color={c.fgSubtle} />}
      <Text variant="label" weight="700" style={{ color: tone(resultTone(row.percent)) }}>
        {fmtPercent(row.percent)}
      </Text>
    </Pressable>
  );
}

function IndicatorDescription({ indicator }: { indicator: CorporateIndicator }) {
  const { t } = useTranslation();
  const levelKey = { republic: 'levelRepublic', lower: 'levelLower', regional: 'levelRegional' } as const;
  const rows: [string, string | null][] = [
    [t('kpiCorp.descApplies'), indicator.applies_to],
    [t('kpiCorp.descLevel'), t(`kpiCorp.${levelKey[indicator.level]}` as const)],
    [t('kpiCorp.colUnit'), indicator.measure],
    [t('kpiCorp.descTarget'), indicator.target_note],
    [t('kpiCorp.descMethod'), indicator.calc_method],
    [t('kpiCorp.descPeriod'), t('kpiCorp.quarterly')],
  ];
  return (
    <View style={styles.desc}>
      {rows
        .filter(([, v]) => !!v)
        .map(([k, v]) => (
          <View key={k}>
            <Text variant="caption" tone="subtle">
              {k}
            </Text>
            <Text variant="caption">{v}</Text>
          </View>
        ))}
    </View>
  );
}

export function CorporateMatrix({
  grid,
  onEdit,
}: {
  grid: UseQueryResult<CorporateGrid>;
  onEdit: (row: ListRow) => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const tone = useToneColor();
  const data = grid.data;
  const [mode, setMode] = useState<Mode>('branch');
  const [kind, setKind] = useState<Kind>('');
  const [search, setSearch] = useState('');
  const [onlyFilled, setOnlyFilled] = useState(false);
  const [open, setOpen] = useState<Set<string>>(new Set());

  const view = useMemo(() => filterMatrix(data, { kind, search, onlyFilled }), [data, kind, search, onlyFilled]);
  const groups = useMemo(() => groupByBranch(view.rows), [view.rows]);
  const byIndicator = useMemo(
    () =>
      view.indicators.map((g) => ({
        g,
        rows: view.rows.filter((r) => r.indicator.id === g.indicator.id),
      })),
    [view],
  );
  const toggleOpen = (k: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  if (grid.isLoading) return <LoadingView />;
  if (grid.isError && !data) return <ErrorState title={t('kpiCorp.loadError')} onRetry={() => void grid.refetch()} />;

  const header = (
    <View style={styles.header}>
      <Segmented
        testID="matrix-mode"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'branch' as Mode, label: t('kpiCorp.matrixByBranch') },
          { value: 'indicator' as Mode, label: t('kpiCorp.matrixByIndicator') },
        ]}
      />
      <SearchField value={search} onChangeText={setSearch} placeholder={t('kpiCorp.searchBranch')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label={t('kpiCorp.kindAll')} selected={kind === ''} onPress={() => setKind('')} />
        <Chip label={t('kpiCorp.kindMain')} selected={kind === 'main'} onPress={() => setKind('main')} />
        <Chip label={t('kpiCorp.kindExtra')} selected={kind === 'extra'} onPress={() => setKind('extra')} />
      </ScrollView>
      <View style={styles.switchRow}>
        <Text variant="label" tone="muted" style={styles.flex}>
          {t('kpiCorp.onlyFilled')}
        </Text>
        <Toggle testID="matrix-only-filled" value={onlyFilled} onValueChange={setOnlyFilled} accessibilityLabel={t('kpiCorp.onlyFilled')} />
      </View>
      {mode === 'branch' && view.indicators.length > 0 && (
        <View style={[styles.card, { backgroundColor: c.brandSoft, borderColor: c.border }]} testID="matrix-total">
          <Text variant="label" weight="700">
            {t('kpiCorp.total')}
          </Text>
          {view.indicators.map((g, i) => (
            <View key={g.indicator.id} style={styles.totalLine}>
              <Text variant="caption" style={styles.flex} numberOfLines={2}>{`${i + 1}. ${g.indicator.name}`}</Text>
              <Text variant="caption" tone="muted">{`${fmt(g.total.plan)} / ${fmt(g.total.fact)}`}</Text>
              <Text variant="label" weight="700" style={{ color: tone(resultTone(g.total.percent)) }}>
                {fmtPercent(g.total.percent)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  const empty = <EmptyState title={view.indicators.length === 0 ? t('kpiCorp.empty') : t('kpiCorp.emptyFiltered')} />;
  const refresh = <RefreshControl refreshing={grid.isFetching && !grid.isLoading} onRefresh={() => void grid.refetch()} />;

  if (mode === 'branch') {
    return (
      <FlatList
        testID="matrix-branches"
        data={groups}
        keyExtractor={(g) => String(g.branch_id)}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshControl={refresh}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: g }) => {
          const k = `b${g.branch_id}`;
          const isOpen = open.has(k);
          return (
            <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
              <Pressable testID={`branch-${g.branch_id}`} onPress={() => toggleOpen(k)} style={styles.cardHead} accessibilityRole="button">
                <Text variant="label" weight="700" style={styles.flex} numberOfLines={2}>
                  {g.branch_name}
                </Text>
                <Icon name={isOpen ? 'arrowUp' : 'arrowDown'} size={16} color={c.fgMuted} />
              </Pressable>
              {isOpen &&
                g.rows.map((r) => (
                  <CellLine key={r.id} row={r} title={r.indicator.name} onPress={() => onEdit(r)} />
                ))}
            </View>
          );
        }}
      />
    );
  }

  return (
    <FlatList
      testID="matrix-indicators"
      data={byIndicator}
      keyExtractor={(x) => String(x.g.indicator.id)}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      refreshControl={refresh}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item: { g, rows } }) => {
        const k = `i${g.indicator.id}`;
        const isOpen = open.has(k);
        return (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]}>
            <Pressable testID={`indicator-${g.indicator.id}`} onPress={() => toggleOpen(k)} style={styles.cardHead} accessibilityRole="button">
              <View style={styles.flex}>
                <Text variant="label" weight="700">
                  {g.indicator.name}
                </Text>
                <View style={styles.badges}>
                  <Badge label={t(g.indicator.kind === 'main' ? 'kpiCorp.kindMain' : 'kpiCorp.kindExtra')} tone={g.indicator.kind === 'main' ? 'brand' : 'neutral'} />
                  {g.indicator.source === 'ijro' && <Badge label={t('kpiCorp.auto')} tone="info" />}
                </View>
                <Text variant="caption" tone="muted">
                  {`${t('kpiCorp.total')}: ${fmt(g.total.plan)} / ${fmt(g.total.fact)} · ${fmtPercent(g.total.percent)}`}
                </Text>
              </View>
              <Icon name={isOpen ? 'arrowUp' : 'arrowDown'} size={16} color={c.fgMuted} />
            </Pressable>
            {isOpen && <IndicatorDescription indicator={g.indicator} />}
            {isOpen && rows.map((r) => <CellLine key={r.id} row={r} title={r.branch_name} onPress={() => onEdit(r)} />)}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 10, paddingBottom: 10 },
  content: { paddingBottom: 40, gap: 8 },
  chips: { gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: 12, gap: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badges: { flexDirection: 'row', gap: 6, marginVertical: 2 },
  totalLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 8, borderTopWidth: StyleSheet.hairlineWidth },
  desc: { gap: 4, paddingVertical: 4 },
});
