// «Kim nima qildi»: who worked on the chosen days, and one person's day told visit by visit. Written
// for a reader who is not a programmer: no codes, addresses or numbers of pixels.
import React, { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { useTranslation } from 'react-i18next';
import { formatTashkentDate, tashkentWall } from '@/utils/tashkentTime';
import { DatePickerModal } from '@/components/DatePicker';
import { PickerModal } from '@/components/PickerModal';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, ListRow, Pager, Screen, SelectField, Skeleton, Text } from '@/ui';
import { actionPeopleQuery, actionStepsQuery, actionStoryQuery, auditBranchesQuery } from '../api/queries';
import { durationWords, kindBadge, roleLabel, rowSentence, tashkentToday, type ActionRow } from '../utils/actions';
import { COUNTS, sameInARow, type PersonDay, type StoryBlock } from '../utils/story';
import { ActionDetailSheet } from './ActionDetailSheet';
import { JournalSearch } from './JournalSearch';
import { RowChanges } from './RowChanges';

const ALL = -1;
const clock = (iso?: string | null) => tashkentWall(iso)?.slice(11, 16) ?? '';
type Open = { userId: number; day: string };

/** «3 ta sahifa · 2 ta o‘zgartirish»: only what happened. */
function useCounts() {
  const { t } = useTranslation();
  return (of: Partial<Record<(typeof COUNTS)[number], number>>) =>
    COUNTS.filter((k) => of[k]).map((k) => t(`auditLog.n_${k}`, { n: of[k] })).join(' · ');
}

export function StoryTab({ header, initialBranchId }: { header: React.ReactNode; initialBranchId: number | null }) {
  const [open, setOpen] = useState<Open | null>(null);
  const [viewing, setViewing] = useState<ActionRow | null>(null);

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(null);
      return true;
    });
    return () => sub.remove();
  }, [open]);

  return (
    <View style={styles.root}>
      {/* The list stays mounted under a story: its search and page are there on the way back. */}
      <View style={open ? styles.hidden : styles.root}>
        <People header={header} initialBranchId={initialBranchId} onOpen={setOpen} />
      </View>
      {open && <Story open={open} onDay={(day) => setOpen({ ...open, day })} onBack={() => setOpen(null)} onRow={setViewing} />}
      {viewing && <ActionDetailSheet key={viewing.id} row={viewing} onClose={() => setViewing(null)} />}
    </View>
  );
}

function People({ header, initialBranchId, onOpen }: { header: React.ReactNode; initialBranchId: number | null; onOpen: (o: Open) => void }) {
  const { t } = useTranslation();
  const counts = useCounts();
  const [range, setRange] = useState(() => ({ from: tashkentToday(), to: tashkentToday() }));
  const [branchId, setBranchId] = useState(initialBranchId);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [picker, setPicker] = useState<null | 'branch' | 'from' | 'to'>(null);
  const list = useQuery(
    actionPeopleQuery(
      {
        date_from: range.from,
        date_to: range.to,
        ...(branchId != null ? { organization_branch_id: branchId } : {}),
        ...(search ? { search } : {}),
      },
      page,
    ),
  );
  const branches = useQuery(auditBranchesQuery(picker === 'branch' || branchId != null));
  const denied = list.isError && !list.data && isAxiosError(list.error) && list.error.response?.status === 403;

  const row = (p: PersonDay) => {
    const day = tashkentWall(p.last_at)?.slice(0, 10) ?? range.to;
    const name = !p.user_id ? t('auditLog.systemWork') : p.user_name || t('auditLog.unknownUser');
    const times = [
      p.first_at ? `${range.from === range.to ? '' : `${formatTashkentDate(p.last_at)} `}${clock(p.first_at)} – ${clock(p.last_at)}` : '',
      p.active_seconds ? t('auditLog.activeFor', { time: durationWords(p.active_seconds, t) }) : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const pages = (p.top_pages ?? []).map((x) => x.title).filter(Boolean).join(', ');
    return (
      <ListRow
        key={p.user_id ?? 0}
        testID={`person-row-${p.user_id ?? 0}`}
        left={<Avatar name={name} size={36} />}
        title={name}
        subtitle={[p.user_role ? roleLabel(p.user_role, t) : '', p.branch_name].filter(Boolean).join(' · ')}
        subtitleLines={2}
        below={
          <View style={styles.lines}>
            {!!times && <Text variant="label">{times}</Text>}
            <Text variant="caption" tone="muted">
              {counts(p)}
            </Text>
            {!!pages && (
              <Text variant="caption" tone="subtle" numberOfLines={2}>
                {t('auditLog.mostly', { pages })}
              </Text>
            )}
          </View>
        }
        onPress={() => onOpen({ userId: p.user_id ?? 0, day })}
      />
    );
  };

  const renderList = () => {
    if (denied) return <EmptyState title={t('auditLog.denied')} message={t('auditLog.deniedHint')} pose="sad" />;
    if (list.isError && !list.data) return <ErrorState onRetry={() => list.refetch()} />;
    if (list.isPending) return <Skeleton height={260} />;
    const rows = list.data?.items ?? [];
    if (!rows.length) return <EmptyState title={t('auditLog.empty')} message={t('auditLog.emptyHint')} />;
    return rows.map(row);
  };

  return (
    <View style={styles.root}>
      <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
        {header}
        <View style={styles.filters}>
          <JournalSearch
            initial={search}
            busy={list.isFetching}
            onSearch={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder={t('auditLog.peopleSearch')}
          />
          <SelectField
            testID="people-filter-branch"
            label={t('auditLog.colBranch')}
            value={branchId == null ? '' : branches.data?.find((b) => b.id === branchId)?.name || ''}
            placeholder={branchId == null ? t('auditLog.allBranches') : t('auditLog.colBranch')}
            icon="building"
            onPress={() => setPicker('branch')}
          />
          <View style={styles.dates}>
            <View style={styles.flex}>
              <SelectField testID="people-filter-from" label={t('auditLog.dateFrom')} value={formatTashkentDate(range.from)} icon="calendar" onPress={() => setPicker('from')} />
            </View>
            <View style={styles.flex}>
              <SelectField testID="people-filter-to" label={t('auditLog.dateTo')} value={formatTashkentDate(range.to)} icon="calendar" onPress={() => setPicker('to')} />
            </View>
          </View>
        </View>
        <Card>
          {!!list.data && (
            <Text variant="caption" tone="subtle" style={styles.total}>
              {t('auditLog.peopleTotal', { n: list.data.total })}
            </Text>
          )}
          {renderList()}
          <Pager page={page} pages={list.data?.pages ?? 1} onPage={setPage} />
        </Card>
      </Screen>

      {picker === 'branch' && (
        <PickerModal
          avatars={false}
          visible
          title={t('auditLog.colBranch')}
          options={[
            { value: ALL, label: t('auditLog.allBranches') },
            ...(branches.data ?? []).map((b) => ({ value: b.id, label: b.name || '—' })),
          ]}
          loading={branches.isFetching}
          selected={branchId ?? ALL}
          onClose={() => setPicker(null)}
          onSelect={(v) => {
            setBranchId(v === ALL ? null : v);
            setPage(1);
            setPicker(null);
          }}
        />
      )}
      {(picker === 'from' || picker === 'to') && (
        <DatePickerModal
          visible
          value={range[picker]}
          title={t(picker === 'from' ? 'auditLog.dateFrom' : 'auditLog.dateTo')}
          // A range turned inside out would be refused: the other end follows.
          onConfirm={(d) => {
            setRange(picker === 'from' ? { from: d, to: d > range.to ? d : range.to } : { to: d, from: d < range.from ? d : range.from });
            setPage(1);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </View>
  );
}

function Story({ open, onDay, onBack, onRow }: { open: Open; onDay: (day: string) => void; onBack: () => void; onRow: (r: ActionRow) => void }) {
  const { t, i18n } = useTranslation();
  const counts = useCounts();
  const lang = i18n.language === 'ru' ? 'ru' : undefined;
  const story = useQuery(actionStoryQuery(open.userId, open.day, lang));
  const [picking, setPicking] = useState(false);
  const data = story.data;
  const sum = data?.summary ?? {};
  const name = open.userId === 0 ? t('auditLog.systemWork') : data?.user_name || '';
  const blocks = data?.blocks ?? [];

  return (
    <View style={styles.root}>
      <Screen refreshing={story.isRefetching} onRefresh={() => void story.refetch()}>
        <View style={styles.filters}>
          <Button testID="story-back" label={t('auditLog.backToPeople')} icon="chevronLeft" variant="neutral" size="sm" onPress={onBack} />
          <SelectField testID="story-day" label={t('auditLog.storyDay')} value={formatTashkentDate(open.day)} icon="calendar" onPress={() => setPicking(true)} />
        </View>
        {story.isError && !data ? (
          <ErrorState onRetry={() => story.refetch()} />
        ) : story.isPending ? (
          <Skeleton height={300} />
        ) : (
          <>
            <Card>
              <View style={styles.lines} testID="story-summary">
                <Text variant="heading">{name}</Text>
                <Text variant="caption" tone="muted">
                  {[data?.user_role ? roleLabel(data.user_role, t) : '', data?.branch_name].filter(Boolean).join(' · ')}
                </Text>
                {!!sum.first_at && (
                  <Text variant="body">
                    {[
                      `${clock(sum.first_at)} – ${clock(sum.last_at)}`,
                      sum.active_seconds ? t('auditLog.activeFor', { time: durationWords(sum.active_seconds, t) }) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                )}
                <Text variant="label" tone="muted">
                  {counts(sum)}
                </Text>
              </View>
            </Card>
            {!blocks.length && <EmptyState title={t('auditLog.empty')} message={t('auditLog.emptyHint')} />}
            {blocks.map((b, i) => (
              <Visit key={`${b.from}-${i}`} index={i} block={b} userId={open.userId} lang={lang} onRow={onRow} />
            ))}
            {data?.truncated && (
              <Text variant="caption" tone="muted">
                {t('auditLog.truncated')}
              </Text>
            )}
          </>
        )}
      </Screen>
      {picking && <DatePickerModal visible value={open.day} title={t('auditLog.storyDay')} onConfirm={onDay} onClose={() => setPicking(false)} />}
    </View>
  );
}

/** One visit of a page: when, where, how long, what mattered; every step on demand. */
function Visit({ block, index, userId, lang, onRow }: { block: StoryBlock; index: number; userId: number; lang?: string; onRow: (r: ActionRow) => void }) {
  const { t, i18n } = useTranslation();
  const [all, setAll] = useState(false);
  const steps = useQuery({ ...actionStepsQuery(userId, block.from, block.to, lang), enabled: all });
  const rows = (all ? steps.data : undefined) ?? block.items ?? [];
  const say = (r: ActionRow) => rowSentence(r, t, i18n.language);
  // Every step on demand means every step: only the short version counts the repeats.
  const lines = all ? rows.map((row) => ({ row, times: 1 })) : sameInARow(rows, say);
  const spent = [
    block.seconds ? durationWords(block.seconds, t) : '',
    block.clicks ? t('auditLog.n_clicks', { n: block.clicks }) : '',
    block.inputs ? t('auditLog.n_inputs', { n: block.inputs }) : '',
    block.away_seconds ? t('auditLog.awayFor', { time: durationWords(block.away_seconds, t) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const from = clock(block.from);
  const to = clock(block.to);

  return (
    <Card style={styles.visit}>
      <View style={styles.lines} testID={`story-block-${index}`}>
        <View style={styles.head}>
          <Text variant="label" weight="700">
            {to && to !== from ? `${from} – ${to}` : from}
          </Text>
          {!!block.source && block.source !== 'system' && (
            <Badge label={t(`auditLog.on_${block.source === 'mobile' ? 'mobile' : 'web'}`)} tone="neutral" />
          )}
        </View>
        <Text variant="body" weight="700">
          {[block.page_title, block.resource_label].filter(Boolean).join(' — ') || (userId === 0 ? t('auditLog.systemWork') : t('auditLog.noPage'))}
        </Text>
        {!!spent && (
          <Text variant="caption" tone="muted">
            {spent}
          </Text>
        )}
      </View>
      {lines.map(({ row: r, times }) => {
        const status = kindBadge(r.kind, r.event, t);
        return (
        <ListRow
          key={r.id}
          testID={`story-row-${r.id}`}
          left={
            <Text variant="caption" tone="subtle">
              {clock(r.happened_at || r.created_at)}
            </Text>
          }
          title={times > 1 ? `${say(r)} · ${t('auditLog.inARow', { n: times })}` : say(r)}
          titleLines={4}
          below={
            status || r.changes?.length || r.error || r.note ? (
              <View style={styles.rowExtra}>
                {status && <Badge testID={`story-kind-${r.id}`} label={status.label} tone={status.tone} />}
                <RowChanges row={r} />
              </View>
            ) : undefined
          }
          onPress={() => onRow(r)}
        />
        );
      })}
      {all && steps.isPending && <Skeleton height={80} />}
      {all && steps.isError && <ErrorState onRetry={() => steps.refetch()} />}
      {(block.steps_total ?? 0) > (block.items?.length ?? 0) && (
        <Button
          testID={`story-steps-${index}`}
          label={all ? t('auditLog.fewerSteps') : t('auditLog.allSteps', { n: block.steps_total })}
          variant="link"
          size="sm"
          onPress={() => setAll((v) => !v)}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hidden: { display: 'none' },
  filters: { gap: 10, marginBottom: 12, alignItems: 'stretch' },
  dates: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  lines: { gap: 3 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  visit: { marginTop: 10 },
  total: { marginBottom: 4 },
  rowExtra: { gap: 4, alignItems: 'flex-start' },
});
