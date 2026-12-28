// The family picker of the registrar's forms: searched and paged on the server.
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { familiesList } from '../api/queries';
import { useOffsetList } from '../api/useOffsetList';
import type { Family } from '../types';
import { ChoiceField } from './forms';

export function FamilyField({ label, noneLabel, value, onChange, withCount, testID }: {
  label: string;
  noneLabel: string;
  value: number | null;
  onChange: (id: number | null, family?: Family) => void;
  /** Show how many members each family has. */
  withCount?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const families = useOffsetList(familiesList(term));
  // A later search may not hold the chosen family: its name is kept.
  const [picked, setPicked] = useState<Family>();
  return (
    <ChoiceField
      label={label}
      value={value}
      valueLabel={picked?.id === value ? picked.name : undefined}
      noneLabel={noneLabel}
      options={families.rows.map((f) => ({ value: f.id, label: f.name, sub: withCount ? `${f.members.length} ${t('sanatorium.members')}` : undefined }))}
      onChange={(id) => {
        const family = families.rows.find((f) => f.id === id);
        setPicked(family);
        onChange(id, family);
      }}
      loading={families.isPending}
      source={families}
      onSearchChange={setTerm}
      onEndReached={families.onEndReached}
      loadingMore={families.loadingMore}
      testID={testID}
    />
  );
}
