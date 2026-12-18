// Speech samples (Nutq namunalari): master-admin screen, port of the web v2 SpeechSamplesPage.
// Status tiles (counts + minutes, tap = filter), keeping notice, search + filters (source, model,
// date range), server pagination, row tap = review sheet (listen, correct text, confirm/reject/
// delete), selection mode with bulk confirm / reject / return-to-new / delete, training-set export.
// Left out vs web: the link to Settings (settings are web-only) and per-page size choice.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { DatePickerModal } from '@/components/DatePicker';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { saveBinaryFile } from '@/lib/saveFile';
import { getApiErrorMessage } from '@/api/errors';
import { apiClient } from '@/api/client';
import { SPEECH_SAMPLES } from '@/api/urls';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { useTheme } from '@/theme/ThemeProvider';
import { Badge, Button, Card, Chip, EmptyState, ErrorState, ListRow, PageHeader, Pager, Screen, SearchField, SelectField, Skeleton, Text } from '@/ui';
import { bulkDelete, bulkStatus, speechKeys, speechSamplesQuery } from '../api/queries';
import { ReviewSheet } from '../components/ReviewSheet';
import {
  EMPTY_FILTERS, SOURCES, STATUSES, STATUS_TONE, filterCount, isRangeInvalid, minutes, sampleParams, secs, shownText,
  type SampleFilters, type SampleSource, type SampleStatus,
} from '../utils/speechSamples';

const fmtDay = (d: string) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '');

export default function SpeechSamplesScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const qc = useQueryClient();
  const [filters, setFilters] = useState<SampleFilters>(EMPTY_FILTERS);
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  const [page, setPage] = useState(1);
  const [date, setDate] = useState<null | 'from' | 'to'>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);

  const rangeInvalid = isRangeInvalid(filters);
  const params = sampleParams(filters, debounced);
  const list = useQuery(speechSamplesQuery(params, page, !rangeInvalid));
  const data = list.data;
  const rows = data?.items ?? [];
  const denied = list.isError && !data && isAxiosError(list.error) && list.error.response?.status === 403;
  const paramsKey = JSON.stringify(params);

  // A selection never outlives the filter it was made under (web: useRowSelection resetKey).
  useEffect(() => setSelected(new Set()), [paramsKey, page]);

  const patch = (p: Partial<SampleFilters>) => {
    setFilters((f) => ({ ...f, ...p }));
    setPage(1);
  };
  const refresh = () => qc.invalidateQueries({ queryKey: speechKeys.all });
  const statusLabel = (s: SampleStatus) => t(`speechSamples.status_${s}`);
  const sourceLabel = (s: SampleSource) => t(`speechSamples.source_${s}`);
  const folded = filterCount(filters);
  const active = folded > 0 || !!debounced.trim();

  const toggle = (id: number) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const runBulk = async (action: SampleStatus | 'delete') => {
    const ids = [...selected];
    if (!ids.length) return;
    if (action === 'delete') {
      const ok = await confirm({
        title: t('speechSamples.confirmDeleteMany', { n: ids.length }),
        message: t('speechSamples.deleteHint'),
        confirmLabel: t('common.delete'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
    }
    setBusy(true);
    try {
      if (action === 'delete') {
        const r = await bulkDelete(ids);
        toast.success(t('speechSamples.deleted', { n: r.deleted }));
      } else {
        const r = await bulkStatus(ids, action);
        toast.success(r.skipped ? t('speechSamples.updatedSkipped', { n: r.updated, s: r.skipped }) : t('speechSamples.updated', { n: r.updated }));
      }
      setSelected(new Set());
      await refresh();
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('speechSamples.failed')));
    } finally {
      setBusy(false);
    }
  };

  const exportSet = async () => {
    setBusy(true);
    try {
      const status = filters.status || 'checked';
      const res = await apiClient.get<ArrayBuffer>(`${SPEECH_SAMPLES}/export`, {
        params: { ...params, status },
        responseType: 'arraybuffer',
        timeout: 120_000,
      });
      const r = await saveBinaryFile(res.data, `speech-samples-${status}.zip`, 'application/zip');
      if (r === 'saved') toast.success(t('speechSamples.exportSaved'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('speechSamples.exportFailed')));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <PageHeader
      title={t('speechSamples.title')}
      subtitle={t('speechSamples.subtitle')}
    />
  );

  if (denied) {
    return (
      <Screen>
        {header}
        <Card>
          <EmptyState title={t('common.pageNoAccess')} message={t('common.pageNoAccessHint')} pose="sad" />
        </Card>
      </Screen>
    );
  }

  const renderList = () => {
    if (rangeInvalid) return <EmptyState title={t('auditLog.invalidRange')} />;
    if (list.isError && !data) return <ErrorState onRetry={() => list.refetch()} />;
    if (list.isPending) return <Skeleton height={260} />;
    if (!rows.length) {
      return active ? (
        <EmptyState title={t('common.noMatch')} message={t('common.noMatchHint')} />
      ) : (
        <EmptyState title={t('speechSamples.empty')} message={t('speechSamples.emptyHint')} />
      );
    }
    return rows.map((r) => {
      const on = selected.has(r.id);
      return (
        <ListRow
          key={r.id}
          testID={`speech-row-${r.id}`}
          left={selecting ? (on ? <Icon name="checkDouble" size={22} color={c.brand} /> : <View style={[styles.box, { borderColor: c.borderStrong }]} />) : undefined}
          title={shownText(r) || '—'}
          titleLines={2}
          subtitle={[formatTashkentDateTime(r.created_at), r.user?.name, `${sourceLabel(r.source)}${r.field ? ` · ${r.field}` : ''}`, `${r.model} · ${secs(r.duration)}`]
            .filter(Boolean)
            .join(' · ')}
          below={<View style={styles.below}><Badge label={statusLabel(r.status)} tone={STATUS_TONE[r.status]} /></View>}
          onPress={() => (selecting ? toggle(r.id) : setOpenId(r.id))}
        />
      );
    });
  };

  const open = rows.find((r) => r.id === openId) ?? null;

  return (
    <View style={styles.root}>
      <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
        {header}
        <View style={styles.chips}>
          {STATUSES.map((s) => (
            <Chip
              key={s}
              testID={`speech-tile-${s}`}
              label={`${statusLabel(s)} · ${t('speechSamples.minutes', { n: minutes(data?.seconds[s] ?? 0) })}`}
              count={data?.counts[s] ?? 0}
              selected={filters.status === s}
              onPress={() => patch({ status: filters.status === s ? '' : s })}
            />
          ))}
        </View>
        {data && (
          <Text variant="caption" tone={data.keeping ? 'muted' : 'danger'} testID="speech-keeping" style={styles.note}>
            {data.keeping
              ? data.keep_days > 0
                ? t('speechSamples.keepingFor', { n: data.keep_days })
                : t('speechSamples.keepingForever')
              : t('speechSamples.notKeeping')}
          </Text>
        )}
        <View style={styles.filters}>
          <SearchField
            value={search}
            onChangeText={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={t('speechSamples.searchPlaceholder')}
          />
          <View style={styles.chips}>
            {SOURCES.map((s) => (
              <Chip
                key={s}
                testID={`speech-source-${s}`}
                label={sourceLabel(s)}
                selected={filters.source === s}
                onPress={() => patch({ source: filters.source === s ? '' : s })}
              />
            ))}
            {(data?.models ?? []).map((m) => (
              <Chip
                key={m}
                testID={`speech-model-${m}`}
                label={m}
                selected={filters.model === m}
                onPress={() => patch({ model: filters.model === m ? '' : m })}
              />
            ))}
            {folded > 0 && <Chip testID="speech-filters-reset" label={t('common.clearFilters')} onPress={() => patch(EMPTY_FILTERS)} />}
          </View>
          <View style={styles.dates}>
            <View style={styles.flex}>
              <SelectField testID="speech-from" label={t('speechSamples.dateFrom')} value={fmtDay(filters.from)} icon="calendar" onPress={() => setDate('from')} />
            </View>
            <View style={styles.flex}>
              <SelectField testID="speech-to" label={t('speechSamples.dateTo')} value={fmtDay(filters.to)} icon="calendar" onPress={() => setDate('to')} />
            </View>
          </View>
          {rangeInvalid && <Text variant="caption" tone="danger">{t('auditLog.invalidRange')}</Text>}
          <View style={styles.chips}>
            <Button testID="speech-select-toggle" size="sm" variant="soft" label={selecting ? t('speechSamples.selectDone') : t('speechSamples.selectMode')}
              onPress={() => { setSelecting((v) => !v); setSelected(new Set()); }} />
            {selecting && rows.length > 0 && (
              <Button testID="speech-select-all" size="sm" variant="ghost" label={t('speechSamples.selectAll')} onPress={() => setSelected(new Set(rows.map((r) => r.id)))} />
            )}
            <Button testID="speech-export" size="sm" variant="soft" label={t('speechSamples.export')} loading={busy} disabled={busy} onPress={() => void exportSet()} />
          </View>
          {selecting && selected.size > 0 && (
            <Card>
              <View style={styles.bulk} testID="speech-bulk">
                <Text variant="label">{t('speechSamples.selectedCount', { n: selected.size })}</Text>
                <View style={styles.chips}>
                  <Button testID="speech-bulk-check" size="sm" variant="soft" label={t('speechSamples.markChecked')} disabled={busy} onPress={() => void runBulk('checked')} />
                  <Button testID="speech-bulk-reject" size="sm" variant="soft" label={t('speechSamples.markRejected')} disabled={busy} onPress={() => void runBulk('rejected')} />
                  <Button testID="speech-bulk-new" size="sm" variant="soft" label={t('speechSamples.markNew')} disabled={busy} onPress={() => void runBulk('new')} />
                  <Button testID="speech-bulk-delete" size="sm" variant="dangerGhost" label={t('common.delete')} disabled={busy} onPress={() => void runBulk('delete')} />
                </View>
              </View>
            </Card>
          )}
        </View>
        <Card>
          {!!data && !rangeInvalid && (
            <Text variant="caption" tone="subtle" style={styles.total} testID="speech-total">
              {t('speechSamples.total', { count: data.total })}
            </Text>
          )}
          {renderList()}
          {!rangeInvalid && <Pager page={page} pages={data?.pages ?? 1} onPage={setPage} />}
        </Card>
      </Screen>
      {date && (
        <DatePickerModal
          visible
          value={(date === 'from' ? filters.from : filters.to) || undefined}
          title={t(date === 'from' ? 'speechSamples.dateFrom' : 'speechSamples.dateTo')}
          onConfirm={(d) => patch(date === 'from' ? { from: d } : { to: d })}
          onClose={() => setDate(null)}
        />
      )}
      {open && (
        <ReviewSheet row={open} rows={rows} onOpen={setOpenId} onChanged={refresh} statusLabel={statusLabel} sourceLabel={sourceLabel} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  filters: { gap: 10, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 4 },
  dates: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  below: { marginTop: 4 },
  total: { marginBottom: 4 },
  note: { marginVertical: 6 },
  bulk: { gap: 8 },
  box: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
});
