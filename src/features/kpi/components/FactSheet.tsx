import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Sheet, Text } from '@/ui';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import type { KpiEntry } from '@/types';
import { useSaveKpiFact } from '../api/mutations';
import { parseFact } from '../permissions';

export function FactSheet({ entry, onClose }: { entry: KpiEntry; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveKpiFact(entry.id);
  const [value, setValue] = useState(String(entry.fact_manual ?? entry.fact_value ?? ''));
  const fact = parseFact(value);

  const onSave = () => {
    if (fact == null || save.isPending) return;
    save.mutate(fact, {
      onSuccess: () => {
        toast.success(t('kpi.factSaved'));
        onClose();
      },
    });
  };

  return (
    <Sheet visible scroll onClose={onClose} title={t('kpi.factEnter')}>
      <FormInput
        testID="fact-input"
        label={t('kpi.factManualLabel')}
        value={value}
        onChangeText={setValue}
        keyboardType="numeric"
        error={fact == null && value.trim() ? t('kpi.numberInvalid') : undefined}
      />
      <Text variant="caption" tone="muted">{t('kpi.factCappedHint')}</Text>
      <Button testID="fact-save" full label={t('common.save')} loading={save.isPending} disabled={fact == null} onPress={onSave} />
    </Sheet>
  );
}
