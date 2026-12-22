import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Button, Sheet } from '@/ui';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import type { KpiTask } from '@/types';
import { useReviewKpiTask } from '../api/mutations';
import { parseScore } from '../utils';

/** The supervisor's decision on a submitted task: a grade to confirm, a note to reject. */
export function TaskReviewSheet({
  task, approve, onClose,
}: { task: KpiTask; approve: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const review = useReviewKpiTask();
  const [score, setScore] = useState(task.score != null ? String(task.score) : '');
  const [note, setNote] = useState('');

  const scoreValid = !approve || parseScore(score) != null;
  const valid = scoreValid && (approve || !!note.trim());

  const save = () => {
    if (!valid || review.isPending) return;
    review.mutate(
      { id: task.id, approve, score, note },
      {
        onSuccess: () => {
          toast.success(t(approve ? 'kpi.taskConfirmed' : 'kpi.taskRejected'));
          onClose();
        },
      },
    );
  };

  return (
    <Sheet visible scroll onClose={onClose} title={t(approve ? 'kpi.taskConfirmTitle' : 'kpi.taskRejectTitle')}>
      <View style={styles.body}>
        {approve && (
          <FormInput
            testID="review-score"
            label={t('kpi.scoreLabel')}
            value={score}
            onChangeText={setScore}
            keyboardType="numeric"
            error={scoreValid ? undefined : t('kpi.numberInvalid')}
          />
        )}
        <FormInput
          testID="review-note"
          label={t('kpi.reviewNote')}
          required={!approve}
          value={note}
          onChangeText={setNote}
          multiline
        />
        <Button
          testID="review-save"
          full
          label={t(approve ? 'kpi.taskConfirm' : 'kpi.taskReject')}
          variant={approve ? 'primary' : 'danger'}
          loading={review.isPending}
          disabled={!valid}
          onPress={save}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 4 } });
