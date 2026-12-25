// «Harakatlar»: every screen, press, search and file, newest first. Group chips with the counts of
// the current selection, person / branch / day filters (today by default), server pages, one sheet
// with everything a row holds. Read only.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { useEmployeeListPicker } from '@/lib/useInfinitePicker';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { DatePickerModal } from '@/components/DatePicker';
import { PickerModal, type PickerOption } from '@/components/PickerModal';
import type { Employee } from '@/types';
import { Avatar, Badge, Card, Chip, EmptyState, ErrorState, ListRow, Pager, Screen, SelectField, Skeleton, Text } from '@/ui';
import { actionLogsQuery, actionStatsQuery, auditBranchesQuery } from '../api/queries';
import { ACTION_GROUPS, actionParams, kindBadge, rowSentence, tashkentToday, type ActionFilters, type ActionRow } from '../utils/actions';
import { ActionDetailSheet } from './ActionDetailSheet';
import { JournalSearch } from './JournalSearch';

type Picker = null | 'user' | 'branch' | 'from' | 'to';
const ALL = -1;
const fmtDay = (d: string) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '');

export function ActionsTab({ header, initialBranchId }: { header: React.ReactNode; initialBranchId: number | null }) {
  const { t, i18n } = useTranslation();
  const lang: Record<string, string> = i18n.language === 'ru' ? { lang: 'ru' } : {};
  const [filters, setFilters] = useState<ActionFilters>(() => {
    const today = tashkentToday();
    return { group: 'all', userId: null, userLabel: '', branchId: initialBranchId, from: today, to: today };
  });
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [picker, setPicker] = useState<Picker>(null);
  const [userQuery, setUserQuery] = useState('');
  const [viewing, setViewing] = useState<ActionRow | null>(null);

  const list = useQuery(actionLogsQuery({ ...actionParams(filters, search), ...lang }, page));
  // Counts are for the master admin only: a branch admin's 403 just leaves the chips bare.
  const stats = useQuery(actionStatsQuery(actionParams(filters, search, false)));
  const userPicker = useEmployeeListPicker<Employee & { user_id?: number | null }>({ key: 'audit-users', search: userQuery, enabled: picker === 'user' });
  const branches = useQuery(auditBranchesQuery(picker === 'branch' || filters.branchId != null));
  const denied = list.isError && !list.data && isAxiosError(list.error) && list.error.response?.status === 403;

  const patch = (p: Partial<ActionFilters>) => {
    setFilters((f) => ({ ...f, ...p }));
    setPage(1);
  };

  const count = (g: string) => (g === 'all' ? stats.data?.total : stats.data?.byGroup[g]);
  const people = userPicker.data.filter((e) => e.user_id != null);

  const options: PickerOption[] =
    picker === 'user'
      ? [
          { value: ALL, label: t('auditLog.allUsers') },
          ...people.map((e) => ({
            value: e.user_id as number,
            label: e.legal_name || `#${e.id}`,
            subLabel: e.job_position?.name ?? undefined,
            photo: e.photo_path,
            photoThumb: e.photo_thumb_path,
          })),
        ]
      : [
          { value: ALL, label: t('auditLog.allBranches') },
          ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name || `#${b.id}` })),
        ];

  const onPick = (v: number) => {
    const p = picker;
    setPicker(null);
    if (p === 'user') {
      const e = people.find((x) => x.user_id === v);
      patch(v === ALL ? { userId: null, userLabel: '' } : { userId: v, userLabel: e?.legal_name || '' });
    } else if (p === 'branch') patch({ branchId: v === ALL ? null : v });
  };

  const renderList = () => {
    if (denied) return <EmptyState title={t('auditLog.denied')} message={t('auditLog.deniedHint')} pose="sad" />;
    if (list.isError && !list.data) return <ErrorState onRetry={() => list.refetch()} />;
    if (list.isPending) return <Skeleton height={260} />;
    const rows = list.data?.items ?? [];
    if (!rows.length) return <EmptyState title={t('auditLog.empty')} message={t('auditLog.emptyHint')} />;
    return rows.map((r) => {
      const status = kindBadge(r.kind, r.event, t);
      return (
      <ListRow
        key={r.id}
        testID={`action-row-${r.id}`}
        left={<Avatar name={r.user_name || '?'} size={36} />}
        title={r.user_name || t('auditLog.unknownUser')}
        subtitle={rowSentence(r, t, i18n.language)}
        subtitleLines={4}
        below={
          <View style={styles.below}>
          {status && <Badge testID={`action-kind-${r.id}`} label={status.label} tone={status.tone} />}
          <Text variant="caption" tone="subtle">
            {[
              formatTashkentDateTime(r.happened_at || r.created_at),
              r.event.startsWith('PAGE_') ? null : r.page_title,
              r.place,
              r.branch_name,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          </View>
        }
        onPress={() => setViewing(r)}
      />
      );
    });
  };

  return (
    <View style={styles.root}>
      <Screen refreshing={list.isRefetching} onRefresh={() => void Promise.all([list.refetch(), stats.refetch()])}>
        {header}
        <View style={styles.chips} testID="action-groups">
          {ACTION_GROUPS.map((g) => (
            <Chip
              key={g}
              testID={`action-group-${g}`}
              label={t(`auditLog.grp_${g}`)}
              count={count(g)}
              selected={filters.group === g}
              onPress={() => patch({ group: g })}
            />
          ))}
        </View>

        <View style={styles.filters}>
          <JournalSearch
            initial={search}
            busy={list.isFetching}
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={t('auditLog.actionsSearch')}
          />
          <SelectField
            testID="action-filter-user"
            label={t('auditLog.colUser')}
            value={filters.userId == null ? '' : filters.userLabel || t('auditLog.userSelected', { id: filters.userId })}
            placeholder={t('auditLog.allUsers')}
            icon="user"
            onPress={() => setPicker('user')}
          />
          <SelectField
            testID="action-filter-branch"
            label={t('auditLog.colBranch')}
            value={filters.branchId == null ? '' : branches.data?.find((b) => b.id === filters.branchId)?.name || `#${filters.branchId}`}
            placeholder={t('auditLog.allBranches')}
            icon="building"
            onPress={() => setPicker('branch')}
          />
          <View style={styles.dates}>
            <View style={styles.flex}>
              <SelectField testID="action-filter-from" label={t('auditLog.dateFrom')} value={fmtDay(filters.from)} icon="calendar" onPress={() => setPicker('from')} />
            </View>
            <View style={styles.flex}>
              <SelectField testID="action-filter-to" label={t('auditLog.dateTo')} value={fmtDay(filters.to)} icon="calendar" onPress={() => setPicker('to')} />
            </View>
          </View>
        </View>

        <Card>
          {!!list.data && (
            <Text variant="caption" tone="subtle" style={styles.total} testID="action-total">
              {t('auditLog.total', { count: list.data.total })}
            </Text>
          )}
          {renderList()}
          <Pager page={page} pages={list.data?.pages ?? 1} onPage={setPage} />
        </Card>
      </Screen>

      {(picker === 'user' || picker === 'branch') && (
        <PickerModal
          avatars={picker === 'user'}
          visible
          title={t(picker === 'user' ? 'auditLog.colUser' : 'auditLog.colBranch')}
          options={options}
          loading={picker === 'user' ? userPicker.isFetching : branches.isFetching}
          loadingMore={picker === 'user' ? userPicker.loadingMore : false}
          onEndReached={picker === 'user' ? userPicker.onEndReached : undefined}
          selected={(picker === 'user' ? filters.userId : filters.branchId) ?? ALL}
          onClose={() => setPicker(null)}
          onSelect={onPick}
          onSearchChange={picker === 'user' ? setUserQuery : undefined}
        />
      )}
      {(picker === 'from' || picker === 'to') && (
        <DatePickerModal
          visible
          value={(picker === 'from' ? filters.from : filters.to) || undefined}
          title={t(picker === 'from' ? 'auditLog.dateFrom' : 'auditLog.dateTo')}
          // A range turned inside out would be refused: the other end follows.
          onConfirm={(d) =>
            patch(picker === 'from' ? { from: d, to: d > filters.to ? d : filters.to } : { to: d, from: d < filters.from ? d : filters.from })
          }
          onClose={() => setPicker(null)}
        />
      )}
      {viewing && <ActionDetailSheet key={viewing.id} row={viewing} onClose={() => setViewing(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filters: { gap: 10, marginBottom: 12 },
  dates: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  total: { marginBottom: 4 },
  below: { gap: 4, alignItems: 'flex-start' },
});
