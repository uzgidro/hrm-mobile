// Manual kelish/ketish entry (web TripMovementsPanel «add» dialog). Mounted only
// while open, so every opening starts from the defaults.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { DatePickerModal } from '@/components/DatePicker';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { toast } from '@/lib/toast';
import { Button, Segmented, SelectField, Sheet } from '@/ui';
import { useAddTripMovement, type TripMovementType } from '../api/mutations';
import { orgBranchesQuery } from '../api/queries';

export function AddMovementSheet({ letterId, onClose, onAdded }: { letterId: number; onClose: () => void; onAdded: () => void }) {
  const { t } = useTranslation();
  const add = useAddTripMovement(letterId);
  const { data: branches = [], isLoading } = useQuery(orgBranchesQuery(true));
  const [type, setType] = useState<TripMovementType>('departed');
  const [branchId, setBranchId] = useState<number | null>(null);
  const [date, setDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [note, setNote] = useState('');
  const [picking, setPicking] = useState<'branch' | 'date' | null>(null);

  const save = () =>
    add.mutate(
      { event_type: type, event_date: date, branch_id: branchId, note: note.trim() || null },
      {
        onSuccess: () => {
          toast.success(t('letters.movementAdded'));
          onAdded();
          onClose();
        },
        onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
      },
    );

  return (
    <Sheet scroll visible onClose={onClose} title={t('letters.addMovement')}>
      <View style={styles.body}>
        <Segmented<TripMovementType>
          options={[
            { value: 'departed', label: t('letters.movementDeparted') },
            { value: 'arrived', label: t('letters.movementArrived') },
          ]}
          value={type}
          onChange={setType}
          testID="movement-type"
        />
        <SelectField
          label={t('letters.movementBranch')}
          value={branches.find((b) => b.id === branchId)?.name}
          placeholder={t('letters.placeholderSelect')}
          onPress={() => setPicking('branch')}
          testID="movement-branch"
        />
        <SelectField
          label={t('letters.movementDate')}
          value={dayjs(date).format('DD.MM.YYYY')}
          onPress={() => setPicking('date')}
          icon="calendar"
          testID="movement-date"
        />
        <FormInput label={t('letters.movementNote')} value={note} onChangeText={setNote} multiline />
        <Button label={t('letters.addMovement')} loading={add.isPending} onPress={save} full testID="movement-save" />
      </View>
      <PickerModal
        avatars={false}
        visible={picking === 'branch'}
        title={t('letters.movementBranch')}
        options={branches.map((b) => ({ value: b.id, label: b.name }))}
        loading={isLoading}
        selected={branchId}
        onClose={() => setPicking(null)}
        onSelect={(v) => {
          setBranchId(v);
          setPicking(null);
        }}
      />
      {picking === 'date' && (
        <DatePickerModal visible value={date} title={t('letters.movementDate')} onConfirm={setDate} onClose={() => setPicking(null)} />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 4 },
});
