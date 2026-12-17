// «Kelmaganlarni belgilash»: at the end of the day the doctor ticks who never came, visits and treatments together.
// Ticked at first are only those about whom something says so; people who simply wait in the queue are not.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Button, ListRow, Sheet, Text } from '@/ui';
import { useMarkMissed, useMarkTreatsMissed } from '../api/care2';
import { SelectBox } from '../bulk';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { Appointment } from '../types';
import { fmtTime, sanErrorMessage } from '../utils/sanatorium';
import { looksAbsent, visitTurn, type Treat, type Turn } from '../utils/treatLine';
import { ErrorLine } from './forms';

type Row = { key: string; id: number; kind: 'visit' | Treat['kind']; title: string; sub: string | null; turn: Turn };

export function MissedSheet({ visits, treats = [], onClose }: { visits: Appointment[]; treats?: Treat[]; onClose: () => void }) {
  const { t } = useTranslation();
  const markVisits = useMarkMissed();
  const markTreats = useMarkTreatsMissed();
  const flight = useSingleFlight();
  const rows: Row[] = [
    ...visits.map((a): Row => ({ key: String(a.id), id: a.id, kind: 'visit', title: a.guest?.full_name ?? `#${a.guest_id}`, sub: a.room_number ? `${t('sanatorium.room')} ${a.room_number}` : null, turn: visitTurn(a) })),
    ...treats.map((x): Row => ({ key: `${x.kind}-${x.id}`, id: x.id, kind: x.kind, title: x.guest, sub: x.name, turn: x })),
  ];
  const [on, setOn] = useState<string[]>(() => rows.filter((r) => looksAbsent(r.turn)).map((r) => r.key));
  const [error, setError] = useState<string | null>(null);
  // The list is read again while the window is open: somebody may have been served meanwhile.
  const picked = rows.filter((r) => on.includes(r.key));
  const ids = (k: Row['kind']) => picked.filter((r) => r.kind === k).map((r) => r.id);
  const toggle = (key: string) => setOn((x) => (x.includes(key) ? x.filter((i) => i !== key) : [...x, key]));
  const when = ({ turn }: Row) =>
    (turn.late_from ? t('sanTurn.visit.lateFrom', { time: fmtTime(turn.late_from) }) : turn.called_at ? t('sanDay.call.calledAt', { time: fmtTime(turn.called_at) }) : turn.at ? fmtTime(turn.at) : t('sanCare.queue'));
  const submit = () => flight.run(async () => {
    setError(null);
    try {
      let n = 0;
      if (ids('visit').length > 0) n += (await markVisits.mutateAsync(ids('visit'))).length;
      if (ids('course').length + ids('session').length > 0) n += await markTreats.mutateAsync({ courses: ids('course'), sessions: ids('session') });
      toast.success(t('sanTurn.visit.marked', { n }));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  });
  return (
    <Sheet visible onClose={onClose} title={t('sanTurn.visit.markTitle')} scroll>
      <View style={styles.stack} testID="missed-sheet">
        <Text variant="body" tone="muted">{t('sanTurn.visit.markText')}</Text>
        {rows.map((r) => (
          <ListRow
            key={r.key}
            pressable
            chevron={false}
            testID={`missed-${r.key}`}
            title={r.title}
            subtitle={[when(r), r.sub].filter(Boolean).join(' · ')}
            left={<SelectBox on={on.includes(r.key)} onPress={() => toggle(r.key)} testID={`missed-check-${r.key}`} />}
            onPress={() => toggle(r.key)}
          />
        ))}
        <ErrorLine message={error} testID="missed-error" />
        <Button testID="missed-ok" label={t('sanTurn.visit.markOk', { n: picked.length })} full disabled={picked.length === 0} loading={flight.pending} onPress={() => void submit()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ stack: { gap: 8, paddingBottom: 8 } });
