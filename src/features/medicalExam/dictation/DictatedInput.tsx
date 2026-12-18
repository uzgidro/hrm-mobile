// A form field with a microphone under it: hold the button, speak, let go — the text appears at the
// cursor (or at the end when the field is not focused). Where dictation is not offered it is a plain field.
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, StyleSheet, View, type NativeSyntheticEvent, type TextInputSelectionChangeEventData } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Button, Text } from '@/ui';
import { useDictationStatus, type DictationStatus } from './api';
import { asName, insertSpoken, spokenNumbers } from './insertText';
import { sourceOf, useDictation, type ClipKey } from './useDictation';

type FieldProps = React.ComponentProps<typeof FormInput>;
type Props = FieldProps & {
  /** A one-line name instead of sentences. */
  name?: boolean;
  /** Longest text dictation may leave in the field. */
  limit?: number;
  /** Names the record and the field: a recording that waits for the connection returns to its own place. */
  clip: ClipKey;
  /** +1 when a recording starts, -1 when its text has arrived (the form must not be saved in between). */
  onBusy: (delta: 1 | -1) => void;
};

export function DictatedInput({ name, limit, clip, onBusy, ...field }: Props) {
  const status = useDictationStatus(sourceOf(clip));
  const enabled = status.enabled;
  const caretRef = useRef<{ start: number; end: number } | null>(null);
  // One tree for both cases: the answer comes while the doctor may already be typing, and a field that
  // is mounted anew would lose the keyboard.
  return (
    <View>
      <FormInput
        {...field}
        // A spoken text is long: a one-line field with a microphone wraps and grows instead of hiding it.
        grow={enabled && !field.multiline ? true : field.grow}
        onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
          caretRef.current = e.nativeEvent.selection;
        }}
        onBlur={() => {
          caretRef.current = null;
        }}
      />
      {enabled && <Microphone key={clip} clip={clip} field={field} name={name} limit={limit} onBusy={onBusy} caretRef={caretRef} status={status} />}
    </View>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Microphone({
  field,
  clip,
  name,
  limit,
  onBusy,
  caretRef,
  status,
}: Pick<Props, 'name' | 'limit' | 'clip' | 'onBusy'> & {
  field: FieldProps;
  caretRef: React.RefObject<{ start: number; end: number } | null>;
  status: DictationStatus;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [numbers, setNumbers] = useState<string[]>([]);
  // The doctor may keep typing while the speech is being recognised: insert into what is there NOW.
  const latest = useRef(field);
  useEffect(() => {
    latest.current = field;
  });

  /** Writes into the field and remembers it at once: the next answer may come before the next render. */
  const put = (v: string) => {
    latest.current = { ...latest.current, value: v };
    latest.current.onChangeText(v);
  };
  /** The field as it was before the live words went in: they are replaced, never added up. */
  const liveBase = useRef<{ value: string; start: number; end: number } | null>(null);

  const { state, note, seconds, waiting, press, release, retry, dropWaiting } = useDictation(
    clip,
    (raw, late) => {
      const spoken = name ? asName(raw) : raw;
      const base = late ? null : liveBase.current;
      liveBase.current = null;
      const value = base ? base.value : latest.current.value;
      const at = base ?? (late ? null : caretRef.current) ?? { start: value.length, end: value.length };
      const next = insertSpoken(value, at.start, at.end, spoken, limit);
      put(next.value);
      if (caretRef.current && !late) caretRef.current = { start: next.caret, end: next.caret };
      setNumbers(spokenNumbers(spoken));
    },
    {
      on: status.live,
      onWords: (words) => {
        const { value } = latest.current;
        if (words === null) {
          if (liveBase.current) put(liveBase.current.value);
          liveBase.current = null;
          return;
        }
        if (!liveBase.current) {
          const at = caretRef.current ?? { start: value.length, end: value.length };
          liveBase.current = { value, ...at };
        }
        const b = liveBase.current;
        put(insertSpoken(b.value, b.start, b.end, name ? asName(words) : words, limit).value);
      },
    },
  );

  const busy = state !== 'idle' || waiting > 0;
  const onBusyRef = useRef(onBusy);
  useEffect(() => {
    onBusyRef.current = onBusy;
  });
  useEffect(() => {
    if (!busy) return;
    onBusyRef.current(1);
    return () => onBusyRef.current(-1);
  }, [busy]);

  const start = () => {
    setNumbers([]);
    void press();
  };
  const recording = state === 'recording';
  const caption = recording
    ? `${t('medicalExam.dictation.speak')} ${clock(seconds)}`
    : t(`medicalExam.dictation.${state === 'working' ? 'working' : state === 'starting' ? 'starting' : 'hold'}`);
  const fg = recording ? c.fgOnBrand : c.brandStrong;
  const quiet = note === 'hold' || note === 'allowed' || note === 'limit';

  return (
    <View style={styles.wrap}>
      <View
        testID={field.testID ? `${field.testID}-mic` : undefined}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${field.label}: ${caption}`}
        accessibilityState={{ busy: state === 'working', disabled: state === 'working' }}
        // A screen reader cannot hold: its double tap starts, the next one stops.
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => (recording ? release() : start())}
        onStartShouldSetResponder={() => state !== 'working'}
        onResponderGrant={start}
        onResponderRelease={release}
        onResponderTerminate={release}
        // A finger always moves a little while speaking; the page must not take the touch and scroll.
        onResponderTerminationRequest={() => false}
        style={[styles.button, { backgroundColor: recording ? c.dangerMark : c.brandSoft }]}
      >
        {state === 'working' || state === 'starting' ? <ActivityIndicator size="small" color={fg} /> : <Icon name="mic" size={18} color={fg} />}
        <Text variant="label" style={[styles.caption, { color: fg }]}>
          {caption}
        </Text>
      </View>
      {waiting > 0 && (
        <View style={[styles.waits, { backgroundColor: c.warningSoft }]} testID="dictation-waiting" accessibilityLiveRegion="polite">
          <Text variant="label">{t('medicalExam.dictation.waiting', { n: waiting })}</Text>
          <View style={styles.waitsActions}>
            <Button label={t('medicalExam.dictation.retry')} variant="link" size="sm" onPress={() => void retry()} testID="dictation-retry" />
            <Button label={t('medicalExam.dictation.drop')} variant="dangerGhost" size="sm" onPress={() => void dropWaiting()} testID="dictation-drop" />
          </View>
        </View>
      )}
      {!!note && (
        <Text variant="label" tone={quiet ? 'muted' : 'danger'} accessibilityLiveRegion="polite" testID="dictation-note">
          {t(`medicalExam.dictation.note_${note}`)}
        </Text>
      )}
      {note === 'blocked' && Platform.OS !== 'web' && (
        <Button label={t('checkin.openSettings')} variant="link" size="sm" onPress={() => void Linking.openSettings()} />
      )}
      {!note && recording && status.keeps && (
        <Text variant="label" tone="muted" testID="dictation-kept">
          {t('medicalExam.dictation.kept')}
        </Text>
      )}
      {!note && numbers.length > 0 && (
        <Text variant="label" weight="600" style={{ color: c.warning }} accessibilityLiveRegion="polite" testID="dictation-numbers">
          {t('medicalExam.dictation.checkNumbers', { numbers: numbers.join(' · ') })}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: -6, marginBottom: 14, gap: 6, alignItems: 'flex-start' },
  button: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    ...(Platform.OS === 'web' ? ({ userSelect: 'none', touchAction: 'none', cursor: 'pointer' } as object) : null),
  },
  waits: { alignSelf: 'stretch', borderRadius: radii.md, padding: 12, gap: 4 },
  waitsActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  caption: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
