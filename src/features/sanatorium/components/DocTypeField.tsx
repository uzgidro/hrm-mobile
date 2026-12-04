// Document type select that sits next to every passport input (staff guest form, walk-in, wizard people).
import React from 'react';
import { useTranslation } from 'react-i18next';
import { DOC_TYPES, type DocType } from '../utils/guests';
import { ChoiceField } from './forms';

export function DocTypeField({ value, onChange, testID }: { value: DocType; onChange: (v: DocType) => void; testID?: string }) {
  const { t } = useTranslation();
  return (
    <ChoiceField
      label={t('sanatorium.docType.label')}
      value={value}
      options={DOC_TYPES.map((d) => ({ value: d as string, label: t(`sanatorium.docType.${d}`) }))}
      onChange={(v) => v && onChange(v as DocType)}
      testID={testID}
    />
  );
}
