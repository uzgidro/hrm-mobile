// «Kelmaganlarni belgilash»: at the end of the day the doctor ticks who never came (everybody is ticked at first).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Button, ListRow, Sheet, Text } from '@/ui';
import { useMarkMissed } from '../api/care2';
import { SelectBox } from '../bulk';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { Appointment } from '../types';
import { apptTime } from '../utils/apptWhen';
import { fmtTime, sanErrorMessage } from '../utils/sanatorium';
import { ErrorLine } from './forms';

export function MissedSheet({ rows, onClose }: { rows: Appointment[]; onClose: () => void }) {
  const { t } = useTranslation();
  const mark = useMarkMissed();
  const flight = useSingleFlight();
  const [off, setOff] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const ids = rows.map((a) => a.id).filter((id) => !off.includes(id));
  const toggle = (id: number) => setOff((x) => (x.includes(id) ? x.filter((i) => i !== id) : [...x, id]));
  const submit = () => flight.run(async () => {
    try {
      const done = await mark.mutateAsync(ids);
      toast.success(t('sanTurn.visit.marked', { n: done.length }));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  });
  return (
    <Sheet visible onClose={onClose} title={t('sanTurn.visit.markTitle')} scroll>
      <View style={styles.stack} testID="missed-sheet">
        <Text variant="body" tone="muted">{t('sanTurn.visit.markText')}</Text>
        {rows.map((a) => (
          <ListRow
            key={a.id}
            pressable
            chevron={false}
            testID={`missed-${a.id}`}
            title={a.guest?.full_name ?? `#${a.guest_id}`}
            subtitle={[a.late_from ? t('sanTurn.visit.lateFrom', { time: fmtTime(a.late_from) }) : apptTime(a, t), a.room_number ? `${t('sanatorium.room')} ${a.room_number}` : null].filter(Boolean).join(' · ')}
            left={<SelectBox on={ids.includes(a.id)} onPress={() => toggle(a.id)} testID={`missed-check-${a.id}`} />}
            onPress={() => toggle(a.id)}
          />
        ))}
        <ErrorLine message={error} testID="missed-error" />
        <Button testID="missed-ok" label={t('sanTurn.visit.markOk', { n: ids.length })} full disabled={ids.length === 0} loading={mark.isPending || flight.pending} onPress={() => void submit()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ stack: { gap: 8, paddingBottom: 8 } });
