// The two decisions that need a written reason: skip a specialist and send the person back.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { Button, Chip, Sheet, Text } from '@/ui';
import { useSendBack, useSkipStation } from '../../api/head';
import { REASON_MIN, RETURN_NOTE_MAX, sendBackCandidates, SKIP_REASON_MAX, type HeadVisit } from '../../utils/head';
import type { Station } from '../../utils/medicalExam';

export function SkipSheet({ station, onClose }: { station: Station | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet
      visible={!!station}
      onClose={onClose}
      title={station ? t('medicalExam.head.skipTitle', { name: station.specialty_name ?? '' }) : undefined}
      scroll
    >
      {station && <SkipForm key={station.id} station={station} onClose={onClose} />}
    </Sheet>
  );
}

function SkipForm({ station, onClose }: { station: Station; onClose: () => void }) {
  const { t } = useTranslation();
  const skip = useSkipStation();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ok = reason.trim().length >= REASON_MIN;

  const submit = async () => {
    setError(null);
    try {
      await skip.mutateAsync({ stationId: station.id, reason });
      toast.success(t('medicalExam.head.skipped'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form}>
      <Text variant="caption" tone="muted">
        {t('medicalExam.head.skipHint')}
      </Text>
      <FormInput
        testID="skip-reason"
        label={t('medicalExam.head.reason')}
        placeholder={t('medicalExam.head.reasonPlaceholder')}
        value={reason}
        onChangeText={setReason}
        maxLength={SKIP_REASON_MAX}
        multiline
        required
      />
      {!!error && (
        <Text variant="label" tone="danger">
          {error}
        </Text>
      )}
      <Button testID="skip-confirm" label={t('medicalExam.head.skip')} full loading={skip.isPending} disabled={!ok} onPress={() => void submit()} />
    </View>
  );
}

export function SendBackSheet({
  visit,
  visible,
  onClose,
  onDone,
}: {
  visit: HeadVisit;
  visible: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('medicalExam.head.sendBackTitle')} scroll>
      {visible && <SendBackForm visit={visit} onDone={onDone} />}
    </Sheet>
  );
}

function SendBackForm({ visit, onDone }: { visit: HeadVisit; onDone: () => void }) {
  const { t } = useTranslation();
  const send = useSendBack();
  const [picked, setPicked] = useState<number[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ok = picked.length > 0 && note.trim().length >= REASON_MIN;

  const submit = async () => {
    setError(null);
    try {
      await send.mutateAsync({ id: visit.id, specialtyIds: picked, note });
      toast.success(t('medicalExam.head.sentBack'));
      onDone();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form}>
      <Text variant="caption" tone="muted">
        {t('medicalExam.head.sendBackHint')}
      </Text>
      <Text variant="label">{t('medicalExam.head.pickSpecialists')}</Text>
      <View style={styles.chips}>
        {sendBackCandidates(visit).map((s) => (
          <Chip
            key={s.id}
            testID={`sendback-${s.specialty_id}`}
            label={s.specialty_name || `#${s.specialty_id}`}
            selected={picked.includes(s.specialty_id)}
            onPress={() =>
              setPicked((p) => (p.includes(s.specialty_id) ? p.filter((x) => x !== s.specialty_id) : [...p, s.specialty_id]))
            }
          />
        ))}
      </View>
      <FormInput
        testID="sendback-note"
        label={t('medicalExam.head.sendBackNote')}
        placeholder={t('medicalExam.head.sendBackNotePlaceholder')}
        value={note}
        onChangeText={setNote}
        maxLength={RETURN_NOTE_MAX}
        multiline
        required
      />
      {!!error && (
        <Text variant="label" tone="danger">
          {error}
        </Text>
      )}
      <Button testID="sendback-confirm" label={t('medicalExam.head.sendBack')} full loading={send.isPending} disabled={!ok} onPress={() => void submit()} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 8, paddingBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
