// Verifix «Копировать»: the plans of the ticked rows go to another quarter (default: the next).
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { foldText } from '@/utils/searchFold';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, SearchField, Sheet, Text, Toggle } from '@/ui';
import { useCopyCorporateValues } from '../api/mutations';
import { cellRef, copyOwnerOptions, isOwnOnly, nextQuarter, samePeriod, type ListRow } from '../utils';
import type { CorporatePeriod } from '../types';
import { PeriodPicker } from './shared';

export function CopySheet({
  rows,
  all,
  period,
  onClose,
  onDone,
}: {
  rows: ListRow[];
  /** Every grid row — the source of the owner choices. */
  all: ListRow[];
  period: CorporatePeriod;
  onClose: () => void;
  onDone: (created: number, skipped: number) => void;
}) {
  const { t } = useTranslation();
  const copy = useCopyCorporateValues();
  const [target, setTarget] = useState<CorporatePeriod>(nextQuarter(period));
  const [error, setError] = useState<string | null>(null);
  const { colors: c } = useTheme();
  // Verifix asks whom to copy to; the owners default to the rows' own.
  const sources = useMemo(() => [...new Set(rows.map((r) => r.branch_id))].sort((a, b) => a - b), [rows]);
  const owners = useMemo(() => copyOwnerOptions(all, rows), [all, rows]);
  const [targets, setTargets] = useState<number[]>(sources);
  const [ownerQ, setOwnerQ] = useState('');
  const ownOnly = isOwnOnly(targets, sources);
  const same = samePeriod(target, period) && ownOnly;
  const needle = foldText(ownerQ.trim());
  const shown = owners.filter((o) => !needle || foldText(o.name).includes(needle));
  const flip = (id: number) => setTargets((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));
  const submit = async () => {
    try {
      const r = await copy.mutateAsync({
        year: period.year,
        quarter: period.quarter,
        target_year: target.year,
        target_quarter: target.quarter,
        items: rows.map(cellRef),
        ...(ownOnly ? {} : { target_branch_ids: targets }),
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
        <Text variant="label" weight="700">
          {t('kpiCorp.copyOwners', { count: targets.length })}
        </Text>
        <View style={styles.switchRow}>
          <Text variant="label" tone="muted" style={styles.flex}>
            {t('kpiCorp.copyOwnOnly')}
          </Text>
          <Toggle
            testID="copy-own-only"
            value={ownOnly}
            onValueChange={(v) => v && setTargets(sources)}
            accessibilityLabel={t('kpiCorp.copyOwnOnly')}
          />
        </View>
        <SearchField testID="copy-owner-search" value={ownerQ} onChangeText={setOwnerQ} placeholder={t('kpiCorp.searchBranch')} />
        <ScrollView style={styles.owners} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {shown.map((o) => {
            const on = targets.includes(o.id);
            return (
              <Pressable key={o.id} testID={`copy-owner-${o.id}`} onPress={() => flip(o.id)} style={styles.owner} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                <View style={[styles.box, { borderColor: c.brand, backgroundColor: on ? c.brand : 'transparent' }]}>
                  {on && <Icon name="check" size={13} color={c.fgOnBrand} />}
                </View>
                <Text variant="body" tone={sources.includes(o.id) ? 'fg' : 'muted'} numberOfLines={1} style={styles.flex}>
                  {o.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
            disabled={same || targets.length === 0}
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
  flex: { flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  owners: { maxHeight: 220 },
  owner: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
