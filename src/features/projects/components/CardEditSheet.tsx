import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { DatePickerModal } from '@/components/DatePicker';
import { toast } from '@/lib/toast';
import type { WorkspaceCardFull } from '@/types';
import { Button, Chip, IconButton, Sheet, SelectField, Text } from '@/ui';
import { useUpdateCard } from '../api/mutations';
import { cardChanges, cardDraft, isValidRange, PRIORITY_VALUES } from '../boardRules';

/** Mounted only while open, so the draft is seeded once and a refetch never overwrites typing. */
export function CardEditSheet({ card, onClose }: { card: WorkspaceCardFull; onClose: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateCard(card.id);
  const [draft, setDraft] = useState(() => cardDraft(card));
  const [picking, setPicking] = useState<null | 'start_date' | 'end_date'>(null);
  const [error, setError] = useState('');
  const rangeOk = isValidRange(draft.start_date, draft.end_date);

  const save = async () => {
    const changes = cardChanges(card, draft);
    if (Object.keys(changes).length === 0) return onClose();
    setError('');
    try {
      await update.mutateAsync(changes);
      toast.success(t('projects.cardSaved'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.saveFailed')));
    }
  };

  const dateRow = (field: 'start_date' | 'end_date', label: string) => (
    <View style={styles.dateRow}>
      <View style={styles.flex}>
        <SelectField
          testID={`card-${field}`}
          label={label}
          icon="calendar"
          value={draft[field] ? dayjs(draft[field]).format('DD.MM.YYYY') : null}
          placeholder={t('projects.noDate')}
          onPress={() => setPicking(field)}
        />
      </View>
      {!!draft[field] && (
        <IconButton
          testID={`card-${field}-clear`}
          icon="close"
          accessibilityLabel={t('projects.clearDate', { field: label })}
          onPress={() => setDraft((d) => ({ ...d, [field]: null }))}
        />
      )}
    </View>
  );

  return (
    <Sheet visible onClose={onClose} title={t('projects.editCard')} scroll>
      <View style={styles.body}>
        <View>
          <FormInput
            testID="card-title-input"
            label={t('projects.cardTitleLabel')}
            value={draft.title}
            maxLength={255}
            onChangeText={(title) => setDraft((d) => ({ ...d, title }))}
          />
          <FormInput
            testID="card-desc-input"
            label={t('projects.descLabel')}
            value={draft.description}
            multiline
            onChangeText={(description) => setDraft((d) => ({ ...d, description }))}
          />
        </View>
        <Text variant="label" tone="muted">{t('projects.priority')}</Text>
        <View style={styles.chips}>
          {PRIORITY_VALUES.map((p) => (
            <Chip
              key={p}
              testID={`card-priority-${p}`}
              label={t(`projects.priority${p}`)}
              selected={draft.priority === p}
              onPress={() => setDraft((d) => ({ ...d, priority: d.priority === p ? null : p }))}
            />
          ))}
        </View>
        {dateRow('start_date', t('projects.startDate'))}
        {dateRow('end_date', t('projects.endDate'))}
        {!rangeOk && <Text variant="caption" tone="danger">{t('projects.badRange')}</Text>}
        {!!error && <Text variant="caption" tone="danger" testID="card-edit-error">{error}</Text>}
        <Button
          testID="card-save"
          label={t('common.save')}
          full
          loading={update.isPending}
          disabled={!draft.title.trim() || !rangeOk}
          onPress={() => void save()}
        />
      </View>
      {picking && (
        <DatePickerModal
          visible
          title={t(picking === 'start_date' ? 'projects.startDate' : 'projects.endDate')}
          value={draft[picking]}
          onConfirm={(iso) => setDraft((d) => ({ ...d, [picking]: iso }))}
          onClose={() => setPicking(null)}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dateRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  flex: { flex: 1 },
});
