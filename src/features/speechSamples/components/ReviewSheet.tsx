// Listen, write what was actually said, mark it; then straight on to the next "new" one in the list.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { TextInput } from '@/ui/scaled';
import { Badge, Button, Sheet, Text } from '@/ui';
import { formatTashkentDateTime } from '@/utils/tashkentTime';
import { toast } from '@/lib/toast';
import { confirm } from '@/lib/confirm';
import { getApiErrorMessage } from '@/api/errors';
import { deleteSample, patchSample } from '../api/queries';
import { STATUS_TONE, shownText, type Sample, type SampleStatus } from '../utils/speechSamples';
import { SamplePlayer } from './SamplePlayer';

export function ReviewSheet({
  row,
  rows,
  onOpen,
  onChanged,
  statusLabel,
  sourceLabel,
}: {
  row: Sample;
  rows: Sample[];
  onOpen: (id: number | null) => void;
  onChanged: () => Promise<unknown>;
  statusLabel: (s: SampleStatus) => string;
  sourceLabel: (s: Sample['source']) => string;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [text, setText] = useState(shownText(row));
  const [saving, setSaving] = useState(false);
  useEffect(() => setText(shownText(row)), [row.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const index = rows.findIndex((r) => r.id === row.id);
  const next = rows.slice(index + 1).find((r) => r.status === 'new') ?? null;

  const save = async (status?: SampleStatus, goNext = false) => {
    setSaving(true);
    try {
      await patchSample(row.id, { corrected_text: text, ...(status ? { status } : {}) });
      await onChanged();
      toast.success(t('speechSamples.saved'));
      onOpen(goNext ? (next?.id ?? null) : row.id);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('speechSamples.failed')));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('speechSamples.confirmDelete'),
      message: t('speechSamples.deleteHint'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await deleteSample(row.id);
      await onChanged();
      onOpen(next?.id ?? null);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('speechSamples.failed')));
    }
  };

  const facts: [string, string][] = [
    [t('speechSamples.colWho'), row.user?.name || '—'],
    [t('speechSamples.colWhere'), `${sourceLabel(row.source)}${row.field ? ` · ${row.field}` : ''}`],
    [t('speechSamples.colModel'), row.model],
  ];

  return (
    <Sheet visible onClose={() => onOpen(null)} title={t('speechSamples.reviewTitle')} scroll>
      <View style={styles.body} testID="speech-review">
        <SamplePlayer id={row.id} />
        {facts.map(([k, v]) => (
          <View key={k}>
            <Text variant="caption" tone="subtle">{k}</Text>
            <Text variant="body">{v}</Text>
          </View>
        ))}
        <View style={styles.badge}>
          <Badge label={statusLabel(row.status)} tone={STATUS_TONE[row.status]} />
        </View>
        <View>
          <Text variant="caption" tone="subtle">{t('speechSamples.modelHeard')}</Text>
          <View style={[styles.heard, { backgroundColor: c.surface2 }]}>
            <Text variant="body" testID="speech-model-text">{row.text || '—'}</Text>
          </View>
        </View>
        <View>
          <Text variant="caption" tone="subtle">{t('speechSamples.rightText')}</Text>
          <TextInput
            testID="speech-right-text"
            value={text}
            onChangeText={setText}
            multiline
            maxLength={5000}
            textAlignVertical="top"
            style={[styles.input, { backgroundColor: c.surface2, color: c.fg }]}
            placeholderTextColor={c.fgSubtle}
          />
          <Text variant="caption" tone="subtle">{t('speechSamples.rightTextHint')}</Text>
        </View>
        {row.checked_by && (
          <Text variant="caption" tone="subtle">
            {t('speechSamples.checkedBy', { who: row.checked_by, at: row.checked_at ? formatTashkentDateTime(row.checked_at) : '—' })}
          </Text>
        )}
        <Button
          testID="speech-check"
          label={next ? t('speechSamples.checkNext') : t('speechSamples.check')}
          loading={saving}
          disabled={saving || !text.trim()}
          onPress={() => void save('checked', true)}
        />
        <Button testID="speech-save" label={t('common.save')} variant="soft" disabled={saving} onPress={() => void save()} />
        <Button testID="speech-reject" label={t('speechSamples.reject')} variant="ghost" disabled={saving} onPress={() => void save('rejected', true)} />
        <Button testID="speech-delete" label={t('common.delete')} variant="dangerGhost" disabled={saving} onPress={() => void remove()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  badge: { flexDirection: 'row' },
  heard: { borderRadius: radii.sm, padding: 12, marginTop: 4 },
  input: { minHeight: 110, borderRadius: radii.sm, padding: 12, marginVertical: 4, fontSize: 16 },
});
