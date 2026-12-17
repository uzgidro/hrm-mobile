// What the line knows about an open visit: the time the guest did not come at and about when they will go in.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/ui';
import type { Appointment } from '../types';
import { fmtTime } from '../utils/sanatorium';

export function VisitTimes({ a }: { a: Appointment }) {
  const { t } = useTranslation();
  if (a.status !== 'scheduled' || (!a.late_from && !a.expected_at)) return null;
  return (
    <View style={styles.row}>
      {!!a.late_from && <Badge label={t('sanTurn.visit.lateFrom', { time: fmtTime(a.late_from) })} tone="warning" testID={`appt-late-${a.id}`} />}
      {!!a.expected_at && <Badge label={t('sanTurn.visit.about', { time: fmtTime(a.expected_at) })} tone="info" testID={`appt-about-${a.id}`} />}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 } });
