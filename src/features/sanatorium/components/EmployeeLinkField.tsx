// Optional link from a guest card to one of our employees (gives the employee discount).
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PickerModal } from '@/components/PickerModal';
import { useEmployeeListPicker } from '@/lib/useInfinitePicker';
import { SelectField } from '@/ui';

export type EmployeeLink = { id: number; name: string } | null;

export function EmployeeLinkField({ value, onChange, testID }: { value: EmployeeLink; onChange: (v: EmployeeLink) => void; testID?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const employees = useEmployeeListPicker({ key: 'sanatorium-guest', search, enabled: open });
  // Value 0 is the «none» row that clears the link.
  const options = [
    { value: 0, label: t('sanatorium.none') },
    ...(employees.data ?? []).map((e) => ({ value: e.id, label: e.legal_name, subLabel: e.job_position?.name, photo: e.photo_path, photoThumb: e.photo_thumb_path })),
  ];
  return (
    <>
      <SelectField style={{ marginBottom: 14 }} label={t('sanatorium.employeeLink')} value={value?.name ?? t('sanatorium.none')} icon="user" onPress={() => setOpen(true)} testID={testID} />
      <PickerModal
        visible={open}
        title={t('sanatorium.employeeLink')}
        options={options}
        loading={employees.isFetching}
        onEndReached={employees.onEndReached}
        loadingMore={employees.loadingMore}
        selected={value?.id ?? 0}
        onClose={() => setOpen(false)}
        onSearchChange={setSearch}
        onSelect={(id) => {
          onChange(id ? { id, name: employees.data?.find((e) => e.id === id)?.legal_name ?? '' } : null);
          setOpen(false);
        }}
      />
    </>
  );
}
