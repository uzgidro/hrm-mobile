// The verdict: sign an exam that waits for the head, or show the signature and reopen it.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Chip, Text } from '@/ui';
import { useFinalizeVisit, useReopenVisit } from '../../api/head';
import { apiErrorCode } from '../../utils/codes';
import {
  CONCLUSION_MAX, DISPENSARY_GROUPS, finalizeBody, HEALTH_INDEXES, headActions, INDEX_NOTE_MAX,
  type DispensaryGroup, type HeadVisit, type HealthIndex,
} from '../../utils/head';
import { FITNESS_VALUES, fitnessTone, type Fitness } from '../../utils/medicalExam';

export function Verdict({ visit, canDecide }: { visit: HeadVisit; canDecide: boolean }) {
  const { t } = useTranslation();
  const actions = headActions(visit, canDecide);
  const reopen = useReopenVisit();

  if (visit.status === 'finalized') {
    const onReopen = async () => {
      const ok = await confirm({
        title: t('medicalExam.head.reopenTitle'),
        message: t('medicalExam.head.reopenConfirm'),
        confirmLabel: t('medicalExam.head.reopenDo'),
        cancelLabel: t('common.cancel'),
        destructive: true,
      });
      if (!ok) return;
      try {
        await reopen.mutateAsync(visit.id);
        toast.success(t('medicalExam.head.reopened'));
      } catch (e) {
        toast.error(getApiErrorMessage(e, t('errors.generic')));
      }
    };
    return (
      <Card title={t('medicalExam.head.signedTitle')} icon="check" tint="green" testID="signed-card">
        <View style={styles.form}>
          <Text variant="caption" tone="muted">
            {[
              t('medicalExam.head.signedBy', { name: visit.finalized_by_name ?? '—' }),
              visit.finalized_at ? dayjs(visit.finalized_at).format('DD.MM.YYYY HH:mm') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {!!visit.final_fitness && (
            <Badge label={t(`medicalExam.fitness.${visit.final_fitness}`)} tone={fitnessTone(visit.final_fitness)} />
          )}
          {!!visit.final_conclusion && <Text variant="body">{visit.final_conclusion}</Text>}
          {!!visit.dispensary_group && (
            <Text variant="label" tone="muted">
              {t('medicalExam.head.dispensaryGroup')}: {visit.dispensary_group}
            </Text>
          )}
          {actions.reopen && (
            <Button testID="reopen" label={t('medicalExam.head.reopen')} variant="dangerGhost" loading={reopen.isPending} onPress={() => void onReopen()} />
          )}
        </View>
      </Card>
    );
  }

  if (!canDecide) return null;
  if (!actions.finalize) {
    return (
      <Card title={t('medicalExam.head.verdict')} icon="checklist" tint="green">
        <Text variant="body" tone="muted" testID="verdict-blocked">
          {t(visit.status === 'planned' || visit.status === 'no_show' ? 'medicalExam.head.notArrived' : 'medicalExam.head.notComplete')}
        </Text>
      </Card>
    );
  }
  return <SignForm visit={visit} />;
}

function SignForm({ visit }: { visit: HeadVisit }) {
  const { t } = useTranslation();
  const finalize = useFinalizeVisit();
  // A reopened visit keeps the earlier verdict as a draft.
  const [fitness, setFitness] = useState<Fitness | null>(visit.final_fitness ?? null);
  const [conclusion, setConclusion] = useState(visit.final_conclusion ?? '');
  const [group, setGroup] = useState<DispensaryGroup | null>(visit.dispensary_group ?? null);
  const [index, setIndex] = useState<HealthIndex | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sign = async () => {
    if (!fitness) return;
    const ok = await confirm({
      title: t('medicalExam.head.signConfirmTitle'),
      message: t('medicalExam.head.signConfirm'),
      confirmLabel: t('medicalExam.head.signDo'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    setError(null);
    try {
      await finalize.mutateAsync({ id: visit.id, body: finalizeBody({ fitness, conclusion, group, index, note }) });
      toast.success(t('medicalExam.head.signedToast'));
    } catch (e) {
      setError(
        apiErrorCode(e) === 'medical_visit_not_complete'
          ? t('medicalExam.head.notComplete')
          : getApiErrorMessage(e, t('errors.generic')),
      );
    }
  };

  return (
    <Card title={t('medicalExam.head.verdict')} icon="checklist" tint="green">
      <View style={styles.form} testID="sign-form">
        <Text variant="caption" tone="muted">
          {t('medicalExam.head.verdictHint')}
        </Text>
        <Text variant="label">{t('medicalExam.head.finalFitness')} *</Text>
        <View style={styles.chips}>
          {FITNESS_VALUES.map((f) => (
            <Chip
              key={f}
              testID={`fitness-${f}`}
              label={t(`medicalExam.fitness.${f}`)}
              tone={fitnessTone(f)}
              tintSelected
              selected={fitness === f}
              onPress={() => setFitness(f)}
            />
          ))}
        </View>
        <FormInput
          testID="final-conclusion"
          label={t('medicalExam.head.finalConclusion')}
          value={conclusion}
          onChangeText={setConclusion}
          maxLength={CONCLUSION_MAX}
          multiline
        />
        <Text variant="label">{t('medicalExam.head.dispensaryGroup')}</Text>
        <View style={styles.chips}>
          <Chip label={t('medicalExam.head.none')} selected={group === null} onPress={() => setGroup(null)} />
          {DISPENSARY_GROUPS.map((g) => (
            <Chip key={g} testID={`group-${g}`} label={g} selected={group === g} onPress={() => setGroup(g)} />
          ))}
        </View>
        <Text variant="label">{t('medicalExam.head.yearlyIndex')}</Text>
        <View style={styles.chips}>
          <Chip label={t('medicalExam.head.none')} selected={index === null} onPress={() => setIndex(null)} />
          {HEALTH_INDEXES.map((h) => (
            <Chip key={h} testID={`index-${h}`} label={t(`medicalExam.healthIndex.${h}`)} selected={index === h} onPress={() => setIndex(h)} />
          ))}
        </View>
        {index && (
          <FormInput label={t('medicalExam.head.indexNote')} value={note} onChangeText={setNote} maxLength={INDEX_NOTE_MAX} multiline />
        )}
        {!!error && (
          <Text variant="label" tone="danger" testID="sign-error">
            {error}
          </Text>
        )}
        <Button testID="sign" label={t('medicalExam.head.sign')} full loading={finalize.isPending} disabled={!fitness} onPress={() => void sign()} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  form: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
