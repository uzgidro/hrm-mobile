// «KPI ro'yxati» — the corporate values laid out like Verifix КПЭ (kpi_list): one row per owner x
// indicator type with Natija % / Reja / Fakt / Holat. As in Verifix the list holds the KPIs that
// were created («Yaratish»; empty cells on request), a row opens its form, and the row / bulk
// actions are Audit, status change, Nusxalash and O'chirish (new ones only).
import React, { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import type { UseQueryResult } from '@tanstack/react-query';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { PickerModal } from '@/components/PickerModal';
import { Icon } from '@/components/Icon';
import { Badge, Button, Chip, EmptyState, ErrorState, IconButton, LoadingView, SearchField, SelectField, Text, Toggle } from '@/ui';
import { useDeleteCorporateValues, useSetCorporateStatus } from '../api/mutations';
import {
  canCopyRow,
  canDeleteRow,
  movableRows,
  statusMoves,
  cellRef,
  copyTargets,
  deleteTargets,
  corpDialogCount,
  EMPTY_CORP_FILTER,
  filterRows,
  SORT_KEYS,
  sortRows,
  type CorpFilter,
  type SortDir,
  type SortKey,
  flatten,
  selectableRows,
  type ListRow,
} from '../utils';
import type { CorporateGrid, CorporatePeriod, CorporateStatus } from '../types';
import { CopySheet } from './CopySheet';
import { CreateSheet } from './CreateSheet';
import { FilterSheet } from './FilterSheet';
import { HistorySheet } from './HistorySheet';
import { PercentBar, PlanFact, StatusBadge } from './shared';

const STATUSES: CorporateStatus[] = ['N', 'I', 'D'];

export function CorporateList({
  period,
  grid,
  onEdit,
}: {
  period: CorporatePeriod;
  grid: UseQueryResult<CorporateGrid>;
  onEdit: (row: ListRow) => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const setStatus = useSetCorporateStatus();
  const remove = useDeleteCorporateValues();
  const data = grid.data;
  const canEdit = !!data?.can_edit;

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<CorpFilter>(EMPTY_CORP_FILTER);
  const [sortKey, setSortKey] = useState<SortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [filtering, setFiltering] = useState(false);
  const [sortPicker, setSortPicker] = useState(false);
  const [showEmpty, setShowEmpty] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [indPicker, setIndPicker] = useState(false);
  const [auditing, setAuditing] = useState<ListRow | null>(null);
  const [creating, setCreating] = useState(false);
  const [copying, setCopying] = useState<ListRow[] | null>(null);

  const all = useMemo(() => flatten(data), [data]);
  const rows = useMemo(
    () => sortRows(filterRows(all, { search, filter, showEmpty }), sortKey, sortDir),
    [all, search, filter, showEmpty, sortKey, sortDir],
  );
  const writable = useMemo(() => selectableRows(rows), [rows]);

  // A new period or filter drops the selection (rows are not the same any more).
  const resetKey = `${period.year}|${period.quarter}|${search}|${JSON.stringify(filter)}|${showEmpty}`;
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) {
    setSeenKey(resetKey);
    setSelected(new Set());
  }

  const picked = (): ListRow[] => {
    const byId = new Map(all.map((r) => [r.id, r]));
    return [...selected].map((id) => byId.get(id)).filter((r): r is ListRow => !!r);
  };
  const clearSelection = () => {
    setSelected(new Set());
    setSelecting(false);
  };
  const toggle = (r: ListRow) => {
    if (!r.editable) return;
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(r.id)) n.delete(r.id);
      else n.add(r.id);
      return n;
    });
  };
  const onRow = (r: ListRow) => (selecting ? toggle(r) : onEdit(r));

  const report = (done: number, skipped: number, doneText: string, partial: 'status' | 'generic') => {
    if (skipped === 0) toast.success(doneText);
    else if (partial === 'status') toast.info(t('kpiCorp.statusPartial', { changed: done, skipped }));
    else toast.info(t('kpiCorp.partial', { done, skipped }));
  };

  const canManage = !!data?.can_manage;
  const moves = useMemo(() => statusMoves(canManage), [canManage]);
  const pickedRows = picked();

  const bulkStatus = async (next: CorporateStatus, from: readonly CorporateStatus[]) => {
    const ok = movableRows(picked(), from);
    if (ok.length === 0) return toast.info(t('kpiCorp.noRight'));
    const go = await confirm({
      title: t('kpiCorp.changeStatus'),
      message: t('kpiCorp.confirmStatus', { count: ok.length, status: t(`kpiCorp.status${next}` as const) }),
      confirmLabel: t('common.confirm'),
      cancelLabel: t('common.cancel'),
    });
    if (!go) return;
    try {
      const r = await setStatus.mutateAsync({
        year: period.year,
        quarter: period.quarter,
        status: next,
        items: ok.map(cellRef),
      });
      clearSelection();
      report(r.changed, r.skipped, t('kpiCorp.bulkStatusDone', { count: r.changed }), 'status');
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    }
  };

  const deleteRows = async (list: ListRow[]) => {
    const { ok, skipped } = deleteTargets(list);
    if (ok.length === 0) return toast.info(t('kpiCorp.deleteOnlyNew'));
    const go = await confirm({
      title: t('common.delete'),
      message: t('kpiCorp.confirmDelete', { count: ok.length }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!go) return;
    try {
      const r = await remove.mutateAsync({ year: period.year, quarter: period.quarter, items: ok.map(cellRef) });
      clearSelection();
      report(r.deleted, r.skipped + skipped, t('kpiCorp.valuesDeleted', { count: r.deleted }), 'generic');
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    }
  };

  const copyRows = () => {
    const { ok } = copyTargets(picked());
    if (ok.length === 0) return toast.info(t('kpiCorp.noRight'));
    setCopying(ok);
  };

  const copyCount = copyTargets(pickedRows).ok.length;
  const deleteCount = deleteTargets(pickedRows).ok.length;

  const begin = data ? dayjs(data.period_start).format('DD.MM.YYYY') : '';
  const end = data ? dayjs(data.period_end).format('DD.MM.YYYY') : '';
  const indLabel = filter.ind.length
    ? filter.ind.map((id) => data?.indicators.find((g) => g.indicator.id === id)?.indicator.name ?? `#${id}`).join(', ')
    : t('kpiCorp.indicatorAll');
  const toggleSt = (s: CorporateStatus) =>
    setFilter((f) => ({ ...f, st: f.st.includes(s) ? f.st.filter((x) => x !== s) : [...f.st, s] }));
  const activeCount = corpDialogCount(filter);

  const header = (
    <View style={styles.header}>
      <SearchField testID="corp-search" value={search} onChangeText={setSearch} placeholder={t('kpiCorp.searchList')} />
      <SelectField
        testID="corp-indicator-filter"
        label={t('kpiCorp.colIndicatorType')}
        value={indLabel}
        onPress={() => setIndPicker(true)}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        <Chip label={t('common.all')} selected={filter.st.length === 0} onPress={() => setFilter((f) => ({ ...f, st: [] }))} />
        {STATUSES.map((s) => (
          <Chip
            key={s}
            testID={`status-filter-${s}`}
            label={t(`kpiCorp.status${s}` as const)}
            selected={filter.st.includes(s)}
            onPress={() => toggleSt(s)}
          />
        ))}
      </ScrollView>
      <View style={styles.actions}>
        <Button
          testID="corp-filter-btn"
          label={activeCount ? `${t('kpiCorp.filter')} (${activeCount})` : t('kpiCorp.filter')}
          icon="filter"
          variant="soft"
          size="sm"
          onPress={() => setFiltering(true)}
        />
        <Button
          testID="corp-sort-btn"
          label={sortKey ? `${t(`kpiCorp.sort_${sortKey}` as const)} ${sortDir === 'asc' ? '↑' : '↓'}` : t('kpiCorp.sort')}
          icon={sortDir === 'asc' ? 'arrowUp' : 'arrowDown'}
          variant="soft"
          size="sm"
          onPress={() => setSortPicker(true)}
        />
      </View>
      <View style={styles.switchRow}>
        <Text variant="label" tone="muted" style={styles.flex}>
          {t('kpiCorp.showEmpty')}
        </Text>
        <Toggle testID="corp-show-empty" value={showEmpty} onValueChange={setShowEmpty} accessibilityLabel={t('kpiCorp.showEmpty')} />
      </View>
      <View style={styles.actions}>
        <Text variant="caption" tone="muted" style={styles.flex}>
          {t('kpiCorp.listTotal', { count: rows.length })}
        </Text>
        {canEdit && (
          <Button testID="corp-create" label={t('kpiCorp.createKpi')} icon="plus" size="sm" onPress={() => setCreating(true)} />
        )}
        {canEdit && writable.length > 0 && (
          <Button
            testID="corp-select-toggle"
            label={selecting ? t('common.cancel') : t('kpiCorp.select')}
            variant="soft"
            size="sm"
            onPress={() => (selecting ? clearSelection() : setSelecting(true))}
          />
        )}
      </View>
      {selecting && (
        <View style={styles.actions}>
          <Text variant="label" weight="700" style={styles.flex} testID="corp-selected-count">
            {t('kpiCorp.selectedCount', { count: selected.size })}
          </Text>
          <Button
            label={t('kpiCorp.selectAll')}
            variant="link"
            size="sm"
            onPress={() => setSelected(new Set(writable.map((r) => r.id)))}
          />
          <Button label={t('kpiCorp.selectNone')} variant="link" size="sm" onPress={() => setSelected(new Set())} />
        </View>
      )}
    </View>
  );

  if (grid.isLoading) return <LoadingView />;
  if (grid.isError && !data) return <ErrorState title={t('kpiCorp.loadError')} onRetry={() => void grid.refetch()} />;

  return (
    <View style={styles.flex}>
      <FlatList
        testID="corp-list"
        data={rows}
        keyExtractor={(r) => String(r.id)}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={grid.isFetching && !grid.isLoading} onRefresh={() => void grid.refetch()} />}
        ListEmptyComponent={
          <EmptyState title={all.some((r) => r.exists) || showEmpty ? t('kpiCorp.emptyFiltered') : t('kpiCorp.emptyCreated')} />
        }
        renderItem={({ item: r }) => {
          const isSel = selected.has(r.id);
          return (
            <Pressable
              testID={`corp-row-${r.id}`}
              onPress={() => onRow(r)}
              onLongPress={() => {
                if (canEdit && r.editable && !selecting) {
                  setSelecting(true);
                  toggle(r);
                }
              }}
              accessibilityRole="button"
              style={[
                styles.row,
                { backgroundColor: c.surface, borderColor: isSel ? c.brand : c.border },
              ]}
            >
              {selecting && (
                <View
                  style={[
                    styles.check,
                    { borderColor: r.editable ? c.brand : c.border, backgroundColor: isSel ? c.brand : 'transparent' },
                  ]}
                >
                  {isSel && <Icon name="check" size={14} color={c.fgOnBrand} />}
                </View>
              )}
              <View style={styles.flex}>
                <Text variant="label" weight="700" numberOfLines={1}>
                  {r.branch_name}
                </Text>
                <Text variant="caption" tone="muted" numberOfLines={2}>
                  {r.indicator.name}
                </Text>
                <Text variant="caption" tone="subtle">
                  {`${begin} — ${end}${r.indicator.measure ? ` · ${r.indicator.measure}` : ''}`}
                </Text>
                <PercentBar percent={r.percent} />
                <PlanFact plan={r.plan} fact={r.fact} />
                <View style={styles.badges}>
                  <StatusBadge status={r.status} />
                  {r.auto && <Badge label={t('kpiCorp.auto')} tone="info" />}
                  {r.status === 'D' && r.editable && <Icon name="lock" size={14} color={c.fgSubtle} />}
                </View>
              </View>
              {!selecting && (
                <View style={styles.rowActions}>
                  <IconButton icon="clock" accessibilityLabel={t('kpiCorp.audit')} onPress={() => setAuditing(r)} testID={`audit-btn-${r.id}`} />
                  {canCopyRow(r) && (
                    <IconButton
                      icon="doc"
                      accessibilityLabel={t('kpiCorp.copy')}
                      onPress={() => setCopying([r])}
                      testID={`copy-btn-${r.id}`}
                    />
                  )}
                  {canDeleteRow(r) && (
                    <IconButton
                      icon="trash"
                      accessibilityLabel={t('common.delete')}
                      onPress={() => void deleteRows([r])}
                      testID={`delete-btn-${r.id}`}
                    />
                  )}
                </View>
              )}
            </Pressable>
          );
        }}
      />

      {selecting && selected.size > 0 && (
        <View style={[styles.bulk, { backgroundColor: c.elevated, borderColor: c.border }]} testID="corp-bulk-bar">
          <Text variant="caption" tone="muted">{`${t('kpiCorp.changeStatus')}:`}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.bulkBtns}>
            {moves.map((m) => {
              const n = movableRows(pickedRows, m.from).length;
              return n === 0 ? null : (
                <Button
                  key={m.key}
                  testID={`bulk-${m.key}`}
                  label={`${t(`kpiCorp.${m.key}` as const)} ${n}`}
                  variant={m.next === 'D' ? 'primary' : 'soft'}
                  size="sm"
                  onPress={() => void bulkStatus(m.next, m.from)}
                />
              );
            })}
            {moves.every((m) => movableRows(pickedRows, m.from).length === 0) && (
              <Text variant="caption" tone="subtle" testID="bulk-no-move">
                {t('kpiCorp.noMove')}
              </Text>
            )}
            {/* Like Verifix «Удалить N»: only the actions the picked rows allow, with counts. */}
            {copyCount > 0 && (
              <Button testID="bulk-copy" label={`${t('kpiCorp.copy')} ${copyCount}`} variant="soft" size="sm" onPress={copyRows} />
            )}
            {deleteCount > 0 && (
              <Button
                testID="bulk-delete"
                label={`${t('common.delete')} ${deleteCount}`}
                variant="dangerGhost"
                size="sm"
                onPress={() => void deleteRows(picked())}
              />
            )}
          </ScrollView>
        </View>
      )}

      {indPicker && (
        <PickerModal
          visible
          avatars={false}
          multiple
          title={t('kpiCorp.colIndicatorType')}
          options={(data?.indicators ?? []).map((g) => ({ value: g.indicator.id, label: g.indicator.name }))}
          selected={filter.ind}
          onClose={() => setIndPicker(false)}
          onSelect={() => undefined}
          onToggle={(v) =>
            setFilter((f) => ({ ...f, ind: f.ind.includes(v) ? f.ind.filter((x) => x !== v) : [...f.ind, v] }))
          }
        />
      )}
      {filtering && (
        <FilterSheet
          value={filter}
          rows={all}
          indicators={(data?.indicators ?? []).map((g) => g.indicator)}
          onClose={() => setFiltering(false)}
          onApply={(next) => {
            setFilter(next);
            setFiltering(false);
          }}
        />
      )}
      {sortPicker && (
        <PickerModal
          visible
          avatars={false}
          title={t('kpiCorp.sort')}
          options={[
            ...SORT_KEYS.flatMap((k, i) => [
              { value: i * 2, label: `${t(`kpiCorp.sort_${k}` as const)} ↑` },
              { value: i * 2 + 1, label: `${t(`kpiCorp.sort_${k}` as const)} ↓` },
            ]),
            { value: -1, label: t('kpiCorp.sortNone') },
          ]}
          selected={sortKey ? SORT_KEYS.indexOf(sortKey) * 2 + (sortDir === 'asc' ? 0 : 1) : -1}
          onClose={() => setSortPicker(false)}
          onSelect={(v) => {
            if (v < 0) setSortKey(null);
            else {
              setSortKey(SORT_KEYS[Math.floor(v / 2)]!);
              setSortDir(v % 2 === 0 ? 'asc' : 'desc');
            }
            setSortPicker(false);
          }}
        />
      )}
      {creating && (
        <CreateSheet
          rows={all}
          onClose={() => setCreating(false)}
          onPick={(r) => {
            setCreating(false);
            onEdit(r);
          }}
        />
      )}
      {copying && (
        <CopySheet
          rows={copying}
          all={all}
          period={period}
          onClose={() => setCopying(null)}
          onDone={(created, skipped) => {
            setCopying(null);
            clearSelection();
            report(created, skipped, t('kpiCorp.copied', { count: created }), 'generic');
          }}
        />
      )}
      {auditing && (
        <HistorySheet
          cell={{ ...cellRef(auditing), year: period.year, quarter: period.quarter }}
          title={`${auditing.branch_name} — ${auditing.indicator.name}`}
          measure={auditing.indicator.measure}
          onClose={() => setAuditing(null)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: 10, paddingBottom: 10 },
  content: { paddingBottom: 90, gap: 8 },
  chips: { gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: radii.lg, borderWidth: 1 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' },
  rowActions: { flexDirection: 'row' },
  bulk: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, gap: 6, borderTopWidth: 1 },
  bulkBtns: { gap: 8 },
});
