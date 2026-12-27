// HOZIR ONLAYN (v2 `OnlineNowStrip`): who is in the system now, from which devices and IPs, and the
// daily peaks of any dates. Presence is kept per sign-in, so one person on a laptop and a phone
// counts once but shows both. Hidden without the right to see it.
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { formatTashkentDate, formatTashkentDateTime, tashkentWall } from '@/utils/tashkentTime';
import { DatePickerModal } from '@/components/DatePicker';
import { Icon } from '@/components/Icon';
import { Badge, Card, Chip, ErrorState, Segmented, SelectField, Skeleton, Text } from '@/ui';
import { onlineHistoryQuery, onlineNowQuery } from '../api/queries';
import { entriesOf, shiftDay, shortAgent, type OnlineDevice, type OnlineUser } from '../utils/auditLog';
import { tashkentToday } from '../utils/actions';

const RANGES = [7, 30, 90] as const;

export function OnlineNowCard() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'now' | 'days'>('now');
  const now = useQuery(onlineNowQuery());

  if (now.isError && !now.data) return null;
  const users = now.data?.users ?? [];
  const shared = users.filter((u) => entriesOf(u) > 1).length;
  const record = now.data?.record;

  return (
    <Card style={styles.card} testID="audit-online">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID="audit-online-toggle"
        style={styles.head}
      >
        <View style={[styles.dot, { backgroundColor: c.success }]} />
        <Text variant="heading">{t('auditLog.onlineNow')}</Text>
        <View style={[styles.count, { backgroundColor: c.successSoft }]}>
          <Text variant="label" tone="success" weight="700" testID="audit-online-count">
            {now.data ? String(now.data.count) : '…'}
          </Text>
        </View>
        <View style={styles.flex} />
        <Icon name={open ? 'arrowUp' : 'arrowDown'} size={16} color={c.fgSubtle} />
      </Pressable>
      <Text variant="caption" tone="muted" testID="audit-online-peaks">
        {`${t('auditLog.onlineToday')}: ${now.data?.today?.count ?? 0} · ${t('auditLog.onlineRecord')}: ${record?.count ?? 0}${record?.day ? ` (${formatTashkentDate(record.day)})` : ''}`}
      </Text>
      {shared > 0 && (
        <View style={styles.shared}>
          <Badge tone="warning" label={t('auditLog.onlineShared', { n: shared })} />
        </View>
      )}
      {open && (
        <View style={[styles.list, { borderTopColor: c.border }]}>
          <Segmented
            testID="audit-online-tabs"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'now', label: t('auditLog.onlineTabNow') },
              { value: 'days', label: t('auditLog.onlineTabDays') },
            ]}
          />
          {tab === 'now' ? <NowList users={users} /> : <DayList />}
        </View>
      )}
    </Card>
  );
}

function NowList({ users }: { users: OnlineUser[] }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  if (!users.length) {
    return (
      <Text variant="caption" tone="subtle">
        {t('auditLog.onlineEmpty')}
      </Text>
    );
  }
  // Accounts with several sign-ins are the ones worth checking, so they come first.
  const sorted = [...users].sort((a, b) => entriesOf(b) - entriesOf(a));
  return (
    <>
      <Text variant="caption" tone="muted">
        {t('auditLog.onlineHint')}
      </Text>
      {sorted.map((u) => {
        const entries = entriesOf(u);
        return (
          <View key={u.user_id} style={[styles.user, { backgroundColor: c.surface2 }]}>
            <Text variant="label">{u.name ?? '—'}</Text>
            {!!u.organization_branch_name && (
              <Text variant="caption" tone="subtle">
                {u.organization_branch_name}
              </Text>
            )}
            {entries > 1 && <Badge tone="warning" label={t('auditLog.onlineEntries', { n: entries })} />}
            {(u.devices ?? []).map((d) => (
              <DeviceRow key={`${d.ip_address}|${d.user_agent}`} device={d} />
            ))}
          </View>
        );
      })}
    </>
  );
}

function DeviceRow({ device: d }: { device: OnlineDevice }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const times = [
    d.last_seen ? t('auditLog.onlineActive', { at: tashkentWall(d.last_seen)?.slice(11, 16) ?? '' }) : '',
    d.signed_in_at ? t('auditLog.onlineSignedIn', { at: formatTashkentDateTime(d.signed_in_at) }) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={[styles.device, { borderTopColor: c.border }]}>
      <View style={styles.deviceHead}>
        <Text variant="caption">{shortAgent(d.user_agent, t('auditLog.mobileApp'))}</Text>
        <Text variant="caption" weight="600">
          {d.ip_address || '—'}
        </Text>
      </View>
      {!!times && (
        <Text variant="caption" tone="subtle">
          {times}
        </Text>
      )}
      {(d.sessions ?? 1) > 1 && (
        <Text variant="caption" weight="600">
          {t('auditLog.onlineSameDevice', { n: d.sessions })}
        </Text>
      )}
    </View>
  );
}

function DayList() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const today = tashkentToday();
  const [range, setRange] = useState(() => ({ from: shiftDay(today, -6), to: today }));
  const [picker, setPicker] = useState<null | 'from' | 'to'>(null);
  const invalid = range.from > range.to;
  const list = useQuery(onlineHistoryQuery(range.from, range.to, !invalid));
  const rows = list.data ?? [];

  const body = () => {
    if (invalid) {
      return (
        <Text variant="caption" tone="danger">
          {t('auditLog.invalidRange')}
        </Text>
      );
    }
    if (list.isError && !list.data) return <ErrorState onRetry={() => list.refetch()} />;
    if (list.isPending) return <Skeleton height={160} />;
    if (!rows.length) {
      return (
        <Text variant="caption" tone="subtle">
          {t('auditLog.onlineNoDays')}
        </Text>
      );
    }
    return rows.map((r) => (
      <View key={r.day} testID={`audit-online-day-${r.day}`} style={[styles.device, styles.deviceHead, { borderTopColor: c.border }]}>
        <Text variant="label">{formatTashkentDate(r.day)}</Text>
        <View style={styles.dayRight}>
          <Text variant="label" weight="700">
            {`${r.approximate ? '≈ ' : ''}${t('auditLog.onlinePeople', { n: r.peak_count })}`}
          </Text>
          <Text variant="caption" tone="subtle">
            {[
              r.peak_count > 0 && r.peak_at ? t('auditLog.onlinePeakAt', { at: tashkentWall(r.peak_at)?.slice(11, 16) ?? '' }) : '',
              r.avg_count != null ? t('auditLog.onlineAvg', { n: r.avg_count }) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </View>
    ));
  };

  return (
    <>
      <View style={styles.chips}>
        {RANGES.map((n) => {
          const from = shiftDay(today, 1 - n);
          return (
            <Chip
              key={n}
              testID={`audit-online-range-${n}`}
              label={t('auditLog.onlineLastDays', { n })}
              selected={range.from === from && range.to === today}
              onPress={() => setRange({ from, to: today })}
            />
          );
        })}
      </View>
      <View style={styles.dates}>
        <View style={styles.flex}>
          <SelectField testID="audit-online-from" label={t('auditLog.dateFrom')} value={formatTashkentDate(range.from)} icon="calendar" onPress={() => setPicker('from')} />
        </View>
        <View style={styles.flex}>
          <SelectField testID="audit-online-to" label={t('auditLog.dateTo')} value={formatTashkentDate(range.to)} icon="calendar" onPress={() => setPicker('to')} />
        </View>
      </View>
      {body()}
      {picker && (
        <DatePickerModal
          visible
          value={range[picker]}
          title={t(picker === 'from' ? 'auditLog.dateFrom' : 'auditLog.dateTo')}
          onConfirm={(d) => d && setRange((r) => ({ ...r, [picker]: d }))}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  count: { borderRadius: radii.pill, paddingHorizontal: 8, paddingVertical: 1 },
  flex: { flex: 1 },
  shared: { marginTop: 6 },
  list: { marginTop: 10, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 8 },
  user: { borderRadius: radii.sm, paddingHorizontal: 12, paddingVertical: 8, gap: 4 },
  device: { paddingVertical: 6, borderTopWidth: StyleSheet.hairlineWidth },
  deviceHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: 12 },
  dayRight: { alignItems: 'flex-end' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  dates: { flexDirection: 'row', gap: 10 },
});
