// «Qachon» of a treatment: in the queue, or at a time. The time is a clock time; a saved free text («ertalab») stays
// as words and can be edited, and words can be written instead of a clock time.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { Button, Chip, Text } from '@/ui';
import { isTimed, timeOf, type Plan } from '../utils/ownLists';
import { TimeField } from './TimeField';

export function WhenField({ value, onChange, testID }: { value: Plan; onChange: (p: Pick<Plan, 'timed' | 'time_text'>) => void; testID: string }) {
  const { t } = useTranslation();
  const timed = isTimed(value);
  const text = value.time_text ?? '';
  const [words, setWords] = useState(() => !!text.trim() && timeOf(text) === null);
  const swap = () => {
    // Words are not a clock time: the empty field must not hide them.
    if (words && timeOf(text) === null) onChange({ timed: true, time_text: '' });
    setWords((v) => !v);
  };
  return (
    <View style={styles.box} testID={testID}>
      <Text variant="label" tone="muted">{t('sanVisit.when')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        <Chip label={t('sanCare.queue')} selected={!timed} onPress={() => onChange({ timed: false, time_text: text })} testID={`${testID}-queue`} />
        <Chip label={t('sanVisit.setTime')} selected={timed} onPress={() => onChange({ timed: true, time_text: text })} testID={`${testID}-timed`} />
      </View>
      {timed && (
        <>
          {words
            ? <FormInput label={t('sanatorium.timeText')} value={text} onChangeText={(v) => onChange({ timed: true, time_text: v })} maxLength={50} testID={`${testID}-words`} />
            : <TimeField label={t('sanatorium.timeText')} value={timeOf(text) ?? ''} onChange={(v) => onChange({ timed: true, time_text: v })} testID={`${testID}-time`} />}
          <Button label={t(words ? 'sanVisit.byClock' : 'sanVisit.inWords')} variant="link" size="sm" style={styles.start} onPress={swap} testID={`${testID}-switch`} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: 6, paddingVertical: 4 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, start: { alignSelf: 'flex-start' } });
