// Verifix «Копировать»: the plans of the ticked rows go to another quarter (default: the next).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { Button, Sheet, Text } from '@/ui';
import { useCopyCorporateValues } from '../api/mutations';
import { cellRef, nextQuarter, samePeriod, type ListRow } from '../utils';
import type { CorporatePeriod } from '../types';
import { PeriodPicker } from './shared';

export function CopySheet({
  rows,
  period,
  onClose,
  onDone,
}: {
  rows: ListRow[];
  period: CorporatePeriod;
  onClose: () => void;
  onDone: (created: number, skipped: number) => void;
}) {
  const { t } = useTranslation();
  const copy = useCopyCorporateValues();
  const [target, setTarget] = useState<CorporatePeriod>(nextQuarter(period));
  const [error, setError] = useState<string | null>(null);
  const same = samePeriod(target, period);
  const submit = async () => {
    try {
      const r = await copy.mutateAsync({
        year: period.year,
        quarter: period.quarter,
        target_year: target.year,
        target_quarter: target.quarter,
        items: rows.map(cellRef),
      });
      onDone(r.created, r.skipped);
    } catch (e) {
      setError(getApiErrorMessage(e));
    }
  };
  return (
    <Sheet visible onClose={onClose} title={t('kpiCorp.copyTitle', { count: rows.length })} scroll>
      <View style={styles.body}>
        <Text variant="caption" tone="muted">
          {t('kpiCorp.copyHint')}
        </Text>
        <Text variant="label" weight="700">{`${t('kpiCorp.targetYear')} / ${t('kpiCorp.targetQuarter')}`}</Text>
        <PeriodPicker value={target} onChange={setTarget} include={[period.year]} />
        {same && (
          <Text variant="caption" tone="danger" testID="copy-same">
            {t('kpiCorp.copySame')}
          </Text>
        )}
        {!!error && (
          <Text variant="label" tone="danger">
            {error}
          </Text>
        )}
        <View style={styles.footer}>
          <Button label={t('common.cancel')} variant="neutral" onPress={onClose} disabled={copy.isPending} />
          <Button
            testID="copy-submit"
            label={t('kpiCorp.copy')}
            icon="plus"
            disabled={same}
            loading={copy.isPending}
            onPress={() => void submit()}
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
