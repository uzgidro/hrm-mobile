// Phone-book numbers of one row (web v2 `PhonePage` inline edit).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import type { PhoneDirectoryEntry } from '@/types';
import { Button, Sheet, Text } from '@/ui';
import { uzPhoneFromInput, uzPhoneInputValue } from '@/utils/phone';
import { useUpdatePhones } from '../api/mutations';
import { maskInternalPhone, phonePatch } from '../utils';

export function PhoneEditSheet({ entry, onClose }: { entry: PhoneDirectoryEntry; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  // Kept as stored until typed into, so an untouched number is never rewritten.
  const [personal, setPersonal] = useState(entry.phone_number ?? '');
  const [internal, setInternal] = useState(entry.internal_phone_number ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = useUpdatePhones();
  const body = phonePatch(entry, personal, internal);

  const submit = () => {
    setError(null);
    save.mutate(
      { id: entry.id, body },
      {
        onSuccess: () => {
          toast.success(t('directory.phoneSaved'));
          onClose();
        },
        onError: (e) => setError(getApiErrorMessage(e, t('directory.phoneSaveError'))),
      },
    );
  };

  return (
    <Sheet visible scroll onClose={onClose} title={entry.legal_name || t('directory.title')}>
      <View style={styles.body}>
        <FormInput
          label={t('directory.phonePersonal')}
          value={uzPhoneInputValue(personal)}
          onChangeText={(v) => setPersonal(uzPhoneFromInput(v))}
          keyboardType="phone-pad"
          testID="edit-phone-personal"
        />
        <FormInput
          label={t('directory.phoneInternal')}
          value={internal}
          onChangeText={(v) => setInternal(maskInternalPhone(v))}
          keyboardType="number-pad"
          maxLength={6}
          testID="edit-phone-internal"
        />
        {error ? <Text variant="body" style={{ color: c.danger }}>{error}</Text> : null}
        <Button
          label={t('common.save')}
          onPress={submit}
          loading={save.isPending}
          disabled={Object.keys(body).length === 0}
          full
          testID="edit-phone-save"
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 12 } });
