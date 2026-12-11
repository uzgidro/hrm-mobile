// Ready phrases under a text field: most used first (max ~6 and «Yana»), a tap appends the sentence, «+ Saqlash»
// keeps the typed text as a new phrase. Personal to the doctor; hidden where the server has no phrases.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Button, Chip } from '@/ui';
import { markPhraseUsed, myPhrasesQuery, useSaveMyPhrase } from '../api/care2';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { PhraseField } from '../types2';
import { appendPhrase, canSavePhrase, phraseChips } from '../utils/ownLists';
import { sanErrorMessage } from '../utils/sanatorium';

const LABEL_MAX = 38;
const short = (s: string) => (s.length > LABEL_MAX ? `${s.slice(0, LABEL_MAX - 1)}…` : s);

export function PhraseChips({ field, value, onChange, max, enabled = true, testID }: { field: PhraseField; value: string; onChange: (v: string) => void; max?: number; enabled?: boolean; testID: string }) {
  const { t } = useTranslation();
  const q = useQuery(myPhrasesQuery(enabled));
  const save = useSaveMyPhrase();
  const flight = useSingleFlight();
  const [all, setAll] = useState(false);
  // An older server (null) or a person without phrases: nothing to show, and no «+ Saqlash» either.
  if (!enabled || q.isError || q.data == null) return null;
  const { shown, more } = phraseChips(q.data, field, all);
  const saveable = canSavePhrase(value, q.data, field);
  if (shown.length === 0 && !saveable) return null;
  const keep = () =>
    flight.run(async () => {
      try {
        await save.mutateAsync({ body: { field, text: value.trim() } });
        toast.success(t('sanDay.phrase.saved'));
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
      }
    });
  return (
    <View style={styles.wrap} testID={testID} accessibilityLabel={t('sanDay.phrase.ready')}>
      {shown.map((p) => (
        <Chip
          key={p.id}
          label={short(p.text)}
          onPress={() => {
            onChange(appendPhrase(value, p.text, max));
            // Counted for the ordering; a failure here must never disturb the visit.
            void markPhraseUsed(p.id).catch(() => undefined);
          }}
          testID={`${testID}-${p.id}`}
        />
      ))}
      {more > 0 && <Chip label={t('sanDay.phrase.more', { count: more })} onPress={() => setAll(true)} testID={`${testID}-more`} />}
      {saveable && <Button label={t('sanDay.phrase.save')} variant="soft" size="sm" icon="plus" loading={save.isPending || flight.pending} onPress={() => void keep()} testID={`${testID}-save`} />}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10, marginTop: -2 } });
