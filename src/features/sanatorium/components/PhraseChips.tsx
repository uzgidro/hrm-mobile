// Ready phrases under a text field: most used first, a tap appends the sentence, «+ Saqlash» keeps the typed text as a
// new phrase. Closed: up to six one-line chips (a long press shows the whole text). Open: all of them in full, in a box
// that scrolls, so a long list never pushes the form away. Personal to the doctor; hidden where the server has none.
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Button, Chip, Sheet, Text } from '@/ui';
import { markPhraseUsed, myPhrasesQuery, useSaveMyPhrase } from '../api/care2';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { MyPhrase, PhraseField } from '../types2';
import { appendPhrase, canSavePhrase, phraseChips } from '../utils/ownLists';
import { sanErrorMessage } from '../utils/sanatorium';

/** About what fits on a chip: a longer phrase is cut. */
const CHIP_CHARS = 30;

export function PhraseChips({ field, value, onChange, max, enabled = true, testID }: { field: PhraseField; value: string; onChange: (v: string) => void; max?: number; enabled?: boolean; testID: string }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const q = useQuery(myPhrasesQuery(enabled));
  const save = useSaveMyPhrase();
  const flight = useSingleFlight();
  const [all, setAll] = useState(false);
  const [full, setFull] = useState<MyPhrase | null>(null);
  // An older server (null) or a person without phrases: nothing to show, and no «+ Saqlash» either.
  if (!enabled || q.isError || q.data == null) return null;
  const { shown, more } = phraseChips(q.data, field, all);
  const saveable = canSavePhrase(value, q.data, field);
  if (shown.length === 0 && !saveable) return null;
  const cut = shown.some((p) => p.text.length > CHIP_CHARS);
  const add = (p: MyPhrase) => {
    onChange(appendPhrase(value, p.text, max));
    // Counted for the ordering; a failure here must never disturb the visit.
    void markPhraseUsed(p.id).catch(() => undefined);
  };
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
      {all ? (
        <ScrollView style={[styles.box, { borderColor: c.border }]} nestedScrollEnabled keyboardShouldPersistTaps="handled" testID={`${testID}-all`}>
          {shown.map((p, i) => (
            <Pressable
              key={p.id}
              onPress={() => add(p)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.item, i > 0 && { borderTopWidth: 1, borderTopColor: c.border }, pressed && { backgroundColor: c.surface2 }]}
              testID={`${testID}-${p.id}`}
            >
              <Text variant="body">{p.text}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        shown.map((p) => <Chip key={p.id} label={p.text} oneLine onPress={() => add(p)} onLongPress={() => setFull(p)} testID={`${testID}-${p.id}`} />)
      )}
      {!all && (more > 0 || cut) && <Chip label={more > 0 ? t('sanDay.phrase.more', { count: more }) : t('sanVisit.more')} onPress={() => setAll(true)} testID={`${testID}-more`} />}
      {all && <Button label={t('sanVisit.less')} variant="link" size="sm" onPress={() => setAll(false)} testID={`${testID}-less`} />}
      {saveable && <Button label={t('sanDay.phrase.save')} variant="soft" size="sm" icon="plus" loading={save.isPending || flight.pending} onPress={() => void keep()} testID={`${testID}-save`} />}
      <Sheet visible={!!full} onClose={() => setFull(null)} title={t('sanDay.phrase.ready')} scroll>
        {full && (
          <View style={styles.full} testID={`${testID}-full`}>
            <Text variant="body">{full.text}</Text>
            <Button label={t('common.add')} icon="plus" full onPress={() => { add(full); setFull(null); }} testID={`${testID}-full-add`} />
          </View>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10, marginTop: -2 },
  box: { width: '100%', maxHeight: 240, borderWidth: 1, borderRadius: radii.md },
  item: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8 },
  full: { gap: 12, paddingBottom: 8 },
});
