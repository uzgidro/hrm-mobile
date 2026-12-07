// The value form of one KPI (Verifix opens a КПЭ row in its form): plan / fact / note, each field
// only writable with its own right (can_plan / can_fact; note with either); closed (D) rows are
// locked; the fact of an auto (ijro) row is never writable.
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { toast } from '@/lib/toast';
import { FormInput } from '@/components/FormInput';
import { Button, Sheet, Text } from '@/ui';
import { useSaveCorporateStakeholders, useSaveCorporateValues } from '../api/mutations';
import { corporateStakeholdersQuery } from '../api/queries';
import { buildValueItem, fieldLocks, fmt, fmtDateTime, type ListRow } from '../utils';
import type { CorporateGrid, CorporateStakeholder } from '../types';
import { StakeholdersSection } from './StakeholdersSection';
import { ReadField, StatusBadge } from './shared';

export function ValueSheet({
  row,
  grid,
  onClose,
}: {
  row: ListRow;
  grid: CorporateGrid | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const save = useSaveCorporateValues();
  // Verifix КПЭ form tab «Заинтересованные лица»: per KPI, loaded and saved with the form.
  const kpi = row.value_id && grid ? { indicator_id: row.indicator.id, branch_id: row.branch_id, year: grid.year, quarter: grid.quarter } : null;
  const stake = useQuery(corporateStakeholdersQuery(kpi));
  const saveStake = useSaveCorporateStakeholders();
  const [people, setPeople] = useState<CorporateStakeholder[] | null>(null);
  const [seenStake, setSeenStake] = useState<unknown>(undefined);
  if (stake.data && stake.data !== seenStake) {
    setSeenStake(stake.data);
    setPeople(stake.data.items);
  }
  const stakeEditable = !!stake.data?.can_manage;
  const peopleDirty = stakeEditable && !!people && JSON.stringify(people) !== JSON.stringify(stake.data?.items ?? []);
  const [plan, setPlan] = useState(row.plan == null ? '' : String(row.plan));
  const [fact, setFact] = useState(row.fact == null ? '' : String(row.fact));
  const [note, setNote] = useState(row.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const locks = fieldLocks(row, !!grid?.can_edit);
  const measure = row.indicator.measure ? ` (${row.indicator.measure})` : '';
  const begin = grid ? dayjs(grid.period_start).format('DD.MM.YYYY') : '';
  const end = grid ? dayjs(grid.period_end).format('DD.MM.YYYY') : '';

  const submit = async () => {
    if (!grid) return;
    const item = buildValueItem(row, { plan, fact, note }, locks);
    if (item === 'bad') return setError(t('kpiCorp.badNumber'));
    if (item === null && !peopleDirty) return onClose();
    try {
      if (item !== null) await save.mutateAsync({ year: grid.year, quarter: grid.quarter, items: [item] });
      if (peopleDirty && kpi && people) await saveStake.mutateAsync({ kpi, items: people });
      toast.success(t('kpiCorp.saved'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e));
    }
  };

  return (
    <Sheet
      visible
      onClose={onClose}
      scroll
      title={locks.readOnly ? t('kpiCorp.viewValue') : row.exists ? t('kpiCorp.editValue') : t('kpiCorp.createValue')}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <ReadField label={t('kpiCorp.colIndicatorType')} value={row.indicator.name} />
        <ReadField label={t('kpiCorp.colOwner')} value={row.branch_name} />
        <ReadField label={`${t('kpiCorp.colBegin')} — ${t('kpiCorp.colEnd')}`} value={`${begin} — ${end}`} />
        {locks.plan ? (
          <ReadField label={`${t('kpiCorp.plan')}${measure}`} value={row.plan == null ? '' : fmt(row.plan)} />
        ) : (
          <FormInput
            testID="value-plan"
            label={`${t('kpiCorp.plan')}${measure}`}
            value={plan}
            onChangeText={setPlan}
            keyboardType="decimal-pad"
          />
        )}
        {locks.fact ? (
          <ReadField label={`${t('kpiCorp.fact')}${measure}`} value={row.fact == null ? '' : fmt(row.fact)} />
        ) : (
          <FormInput
            testID="value-fact"
            label={`${t('kpiCorp.fact')}${measure}`}
            value={fact}
            onChangeText={setFact}
            keyboardType="decimal-pad"
          />
        )}
        {row.auto && (
          <Text variant="caption" tone="muted">
            {t('kpiCorp.autoHint')}
          </Text>
        )}
        {locks.note ? (
          <ReadField label={t('kpiCorp.note')} value={row.note ?? ''} />
        ) : (
          <FormInput testID="value-note" label={t('kpiCorp.note')} value={note} onChangeText={setNote} multiline />
        )}
        <ReadField label={t('kpiCorp.colId')} value={row.value_id == null ? '—' : String(row.value_id)} />
        <ReadField label={t('kpiCorp.colCreatedBy')} value={row.created_by ?? '—'} />
        <ReadField label={t('kpiCorp.colCreatedAt')} value={fmtDateTime(row.created_at)} />
        <ReadField label={t('kpiCorp.colUpdatedBy')} value={row.updated_by ?? '—'} />
        <ReadField label={t('kpiCorp.colUpdatedAt')} value={fmtDateTime(row.updated_at)} />
        <View style={styles.statusRow}>
          <Text variant="label" tone="muted">
            {t('kpiCorp.colStatus')}:
          </Text>
          <StatusBadge status={row.status} />
          {row.status === 'D' && (
            <Text variant="caption" tone="subtle">
              {t('kpiCorp.doneLocked')}
            </Text>
          )}
        </View>
        {kpi ? (
          <StakeholdersSection
            people={people ?? []}
            loading={stake.isLoading}
            readOnly={!stakeEditable}
            error={saveStake.error ? getApiErrorMessage(saveStake.error) : null}
            onChange={setPeople}
          />
        ) : (
          <Text variant="caption" tone="subtle" testID="stake-save-first">
            {t('kpiCorp.stakeSaveFirst')}
          </Text>
        )}
        {!!error && (
          <Text variant="label" tone="danger" testID="value-error">
            {error}
          </Text>
        )}
        <View style={styles.footer}>
          <Button label={locks.readOnly && !stakeEditable ? t('common.close') : t('common.cancel')} variant="neutral" onPress={onClose} />
          {(!locks.readOnly || stakeEditable) && (
            <Button testID="value-save" label={t('common.save')} onPress={() => void submit()} loading={save.isPending || saveStake.isPending} />
          )}
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
