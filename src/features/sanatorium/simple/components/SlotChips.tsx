// Free appointment slots of one doctor for one day as tappable chips (hidden when the server has none).
// With `onQueue` the first chip is «Navbat bo'yicha» (a visit without a time); it is selected while `queue` is true.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button, Text } from '@/ui';
import { slotsQuery } from '../api';

export function SlotChips({ staffId, day, minutes, value, onPick, queue = false, onQueue }: {
  staffId: number | null; day: string; minutes: number; value: string; onPick: (iso: string) => void; queue?: boolean; onQueue?: () => void;
}) {
  const { t } = useTranslation();
  const q = useQuery(slotsQuery(staffId ?? 0, day, minutes, !!staffId));
  const loaded = !!staffId && !q.isPending && !!q.data;
  if (!onQueue && !loaded) return null;
  const slots = loaded ? q.data! : [];
  return (
    <View style={styles.stack}>
      <View style={styles.wrap} testID="slot-chips">
        {!!onQueue && <Button label={t('sanCare.queue')} size="sm" variant={queue ? 'primary' : 'soft'} onPress={onQueue} testID="slot-queue" />}
        {slots.map((s) => (
          <Button key={s} label={dayjs(s).format('HH:mm')} size="sm" variant={!queue && dayjs(s).isSame(dayjs(value)) ? 'primary' : 'soft'} onPress={() => onPick(s)} testID={`slot-${dayjs(s).format('HHmm')}`} />
        ))}
      </View>
      {loaded && slots.length === 0 && <Text variant="caption" tone="muted" testID="slots-none">{t('sanSimple.slots.none')}</Text>}
      {queue && <Text variant="caption" tone="muted" testID="queue-hint">{t('sanCare.queueHint')}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 4, marginBottom: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } });
