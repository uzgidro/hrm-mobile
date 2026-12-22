// A searchable single choice for the sign-up form.
import React, { useState } from 'react';
import { PickerModal } from '@/components/PickerModal';
import { SelectField } from '@/ui';

export function Pick({
  label,
  value,
  options,
  onChange,
  placeholder,
  disabled,
  testID,
}: {
  label: string;
  value: number | null;
  options: { id: number; name: string }[];
  onChange: (id: number) => void;
  placeholder: string;
  disabled?: boolean;
  testID: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SelectField
        testID={testID}
        label={label}
        value={options.find((o) => o.id === value)?.name}
        placeholder={placeholder}
        disabled={disabled}
        onPress={() => setOpen(true)}
      />
      {open && (
        <PickerModal
          visible
          avatars={false}
          title={label}
          options={options.map((o) => ({ value: o.id, label: o.name }))}
          selected={value}
          onClose={() => setOpen(false)}
          onSelect={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
