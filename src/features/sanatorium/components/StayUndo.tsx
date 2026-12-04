// «Qaytarish»: takes back today's wrong check-in, check-out, early leave, cancel or no-show
// of a stay. The server sends `stay.undo` only while it is allowed for this viewer.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Card, Text } from '@/ui';
import { useUndoStay } from '../api/mutations';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { Stay } from '../types';
import { sanErrorMessage } from '../utils/sanatorium';

export function StayUndoCard({ stay }: { stay: Stay }) {
  const { t } = useTranslation();
  const undo = useUndoStay();
  const flight = useSingleFlight();
  const u = stay.undo;
  if (!u) return null;

  const run = () => flight.run(async () => {
    const message = t(`sanatorium.undoAsk.${u.action}`) + (u.count > 1 ? ` ${t('sanatorium.undoGroup', { count: u.count })}` : '');
    if (!(await confirm({ title: t('sanatorium.undoTitle'), message, confirmLabel: t('sanatorium.undo'), cancelLabel: t('common.cancel') }))) return;
    try {
      const res = await undo.mutateAsync(stay.id);
      toast.success(t('sanatorium.undoDone'));
      for (const w of res.warnings ?? []) {
        if (w.code === 'cleaning_kept') toast.info(t('sanatorium.undoCleaningKept', { room: w.room_number ?? '' }));
      }
    } catch (e) {
      toast.error(sanErrorMessage(e, t('errors.generic')));
    }
  });

  return (
    <Card tint="amber" testID="stay-undo">
      <View style={styles.row}>
        <Text variant="caption" tone="muted" style={styles.flex}>{t('sanatorium.undoHint')}</Text>
        <Button testID="stay-undo-btn" label={t('sanatorium.undo')} icon="refresh" variant="soft" size="sm" loading={undo.isPending} onPress={() => void run()} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
