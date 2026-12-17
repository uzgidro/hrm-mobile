// What the line knows about a guest: when they were called, the time they did not come at and about when they go in.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/ui';
import type { Appointment } from '../types';
import { fmtTime } from '../utils/sanatorium';

type Times = { called_at?: string | null; late_from?: string | null; expected_at?: string | null };

/** `called`: the rows of visits say it on their own. */
export function LineTimes({ x, prefix, id, called = false }: { x: Times; prefix: string; id: number; called?: boolean }) {
  const { t } = useTranslation();
  const shown = called ? x.called_at : null;
  if (!shown && !x.late_from && !x.expected_at) return null;
  return (
    <View style={styles.row}>
      {!!shown && <Badge label={t('sanDay.call.calledAt', { time: fmtTime(shown) })} tone="warning" testID={`${prefix}-called-${id}`} />}
      {!!x.late_from && <Badge label={t('sanTurn.visit.lateFrom', { time: fmtTime(x.late_from) })} tone="warning" testID={`${prefix}-late-${id}`} />}
      {!!x.expected_at && <Badge label={t('sanTurn.visit.about', { time: fmtTime(x.expected_at) })} tone="info" testID={`${prefix}-about-${id}`} />}
    </View>
  );
}

export const VisitTimes = ({ a }: { a: Appointment }) => (a.status === 'scheduled' ? <LineTimes x={a} prefix="appt" id={a.id} /> : null);

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 } });
