import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, ListRow, Sheet, Text } from '@/ui';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { toast } from '@/lib/toast';
import type { KpiEntry, KpiMyPermissions } from '@/types';
import { useBulkEntryStatus, type BulkStatusResult } from '../api/mutations';
import { canEntryAction, entryActions, ENTRY_ACTIONS, type EntryAction } from '../permissions';
import { confirmEntryAction, ENTRY_ACTION_KEY, isReturnAction } from './entryStatus';

const REASONS = ['wrong_status', 'no_access', 'used_by_bonus', 'month_closed', 'not_found', 'rejected', 'error'];

/** Change the status of several KPI entries in one request; refused rows are listed with the reason. */
export function EntryStatusSheet({
  entries, perms, onClose,
}: { entries: KpiEntry[]; perms: KpiMyPermissions | undefined; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const bulk = useBulkEntryStatus();
  const movable = entries.filter((e) => entryActions(e, perms).length > 0);
  const [picked, setPicked] = useState<number[]>([]);
  const [result, setResult] = useState<BulkStatusResult | null>(null);

  const selected = movable.filter((e) => picked.includes(e.id));
  const rowsFor = (action: EntryAction) => selected.filter((e) => canEntryAction(e, perms, action));
  const toggle = (id: number) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const allPicked = movable.length > 0 && selected.length === movable.length;

  const run = async (action: EntryAction) => {
    const ids = rowsFor(action).map((e) => e.id);
    if (!ids.length || bulk.isPending) return;
    if (!(await confirmEntryAction(t, action, ids.length))) return;
    bulk.mutate(
      { ids, action },
      {
        onSuccess: (res) => {
          if (res.failed > 0) {
            setResult(res);
            return;
          }
          toast.success(t('kpi.statusChanged', { count: res.changed }));
          onClose();
        },
      },
    );
  };

  const reasonText = (r: BulkStatusResult['results'][number]) => {
    const reason = r.reason && REASONS.includes(r.reason) ? r.reason : 'error';
    // The server's sentence is Uzbek only: a translated code text wins.
    const key = r.code ? `errors.${r.code}` : '';
    const detail = key && i18n.exists(key) ? t(key) : r.message;
    return detail ? `${t(`kpi.reason_${reason}`)}: ${detail}` : t(`kpi.reason_${reason}`);
  };

  return (
    <Sheet visible scroll onClose={onClose} title={t('kpi.changeStatus')}>
      {result ? (
        <View style={styles.body}>
          <Text variant="body">{t('kpi.bulkPartial', { changed: result.changed, total: result.total })}</Text>
          {result.results.filter((r) => !r.ok).map((r) => (
            <View key={r.id} style={styles.refused}>
              <Text variant="label">{entries.find((e) => e.id === r.id)?.indicator?.name ?? `#${r.id}`}</Text>
              <Text variant="caption" tone="danger">{reasonText(r)}</Text>
            </View>
          ))}
          <Button full label={t('common.close')} onPress={onClose} />
        </View>
      ) : (
        <View style={styles.body}>
          <Button
            variant="link"
            label={t(allPicked ? 'kpi.clearSelection' : 'kpi.selectAll')}
            onPress={() => setPicked(allPicked ? [] : movable.map((e) => e.id))}
          />
          {movable.map((e) => {
            const on = picked.includes(e.id);
            return (
              <ListRow
                key={e.id}
                testID={`bulk-row-${e.id}`}
                title={e.indicator?.name || '—'}
                titleLines={2}
                subtitle={t(`kpi.entryStatus_${e.status === 'locked' ? 'D' : !e.status || e.status === 'draft' ? 'N' : e.status}`)}
                onPress={() => toggle(e.id)}
                left={
                  <View style={[styles.box, { borderColor: on ? colors.brand : colors.borderStrong, backgroundColor: on ? colors.brand : colors.surface }]}>
                    {on && <Icon name="check" size={14} color={colors.fgOnBrand} />}
                  </View>
                }
              />
            );
          })}
          <Text variant="caption" tone="muted">{t('kpi.selectedCount', { count: selected.length })}</Text>
          {ENTRY_ACTIONS.filter((a) => rowsFor(a).length > 0).map((a) => (
            <Button
              key={a}
              testID={`bulk-${a}`}
              full
              variant={isReturnAction(a) ? 'soft' : 'primary'}
              label={`${t(ENTRY_ACTION_KEY[a])} (${rowsFor(a).length})`}
              loading={bulk.isPending && bulk.variables?.action === a}
              disabled={bulk.isPending}
              onPress={() => run(a)}
            />
          ))}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8 },
  refused: { gap: 2 },
  box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
