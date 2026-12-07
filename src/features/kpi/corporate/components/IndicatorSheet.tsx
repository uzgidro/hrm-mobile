// Create / edit form of a corporate indicator (v2 IndicatorModal). Stakeholders are per KPI now
// and live in the value form, not here.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { radii } from '@/theme/tokens';
import { FormInput } from '@/components/FormInput';
import { Button, Segmented, Sheet, Text, Toggle } from '@/ui';
import {
  useCreateCorporateIndicator,
  useDeleteCorporateIndicator,
  useUpdateCorporateIndicator,
} from '../api/mutations';
import { EMPTY_INDICATOR } from '../utils';
import type { CorporateIndicator, CorporateIndicatorInput } from '../types';

const orNull = (v: string): string | null => (v.trim() === '' ? null : v);

export function IndicatorSheet({ row, onClose }: { row: CorporateIndicator | null; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateCorporateIndicator();
  const update = useUpdateCorporateIndicator();
  const remove = useDeleteCorporateIndicator();
  const [f, setF] = useState<CorporateIndicatorInput>(() => {
    if (!row) return EMPTY_INDICATOR;
    const { id: _id, ...rest } = row;
    void _id;
    return rest;
  });
  const [order, setOrder] = useState(String(row?.order_no ?? 0));
  const [tried, setTried] = useState(false);
  const set = <K extends keyof CorporateIndicatorInput>(k: K, v: CorporateIndicatorInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const nameBad = tried && !f.name.trim();
  const busy = create.isPending || update.isPending || remove.isPending;

  const submit = async () => {
    setTried(true);
    if (!f.name.trim()) return;
    const body = { ...f, name: f.name.trim(), order_no: Number(order) || 0 };
    try {
      if (row) {
        await update.mutateAsync({ id: row.id, body });
      } else {
        await create.mutateAsync(body);
      }
      toast.success(t('kpiCorp.savedCatalog'));
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e));
    }
  };

  const askDelete = async () => {
    if (!row) return;
    const go = await confirm({
      title: t('common.delete'),
      message: t('kpiCorp.catalogDeleteConfirm'),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!go) return;
    try {
      await remove.mutateAsync(row.id);
      toast.success(t('kpiCorp.deleted'));
      onClose();
    } catch (e) {
      // 409: the indicator already has closed quarters — the server says so, ours is the fallback.
      const status = (e as { response?: { status?: number } })?.response?.status;
      toast.error(getApiErrorMessage(e, status === 409 ? t('kpiCorp.catalogDeleteFailed') : undefined));
    }
  };

  return (
    <Sheet visible onClose={onClose} scroll title={t(row ? 'kpiCorp.editTitle' : 'kpiCorp.createTitle')}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <FormInput
          testID="ind-name"
          label={t('kpiCorp.colName')}
          required
          value={f.name}
          onChangeText={(v) => set('name', v)}
          error={nameBad ? t('kpiCorp.nameRequired') : undefined}
        />
        <Text variant="label" tone="muted">{t('kpiCorp.colKind')}</Text>
        <Segmented
          testID="ind-kind"
          value={f.kind}
          onChange={(v) => set('kind', v)}
          options={[
            { value: 'main' as const, label: t('kpiCorp.kindMain') },
            { value: 'extra' as const, label: t('kpiCorp.kindExtra') },
          ]}
        />
        <Text variant="label" tone="muted">{t('kpiCorp.colLevel')}</Text>
        <Segmented
          testID="ind-level"
          value={f.level}
          onChange={(v) => set('level', v)}
          options={[
            { value: 'republic' as const, label: t('kpiCorp.levelRepublic') },
            { value: 'lower' as const, label: t('kpiCorp.levelLower') },
            { value: 'regional' as const, label: t('kpiCorp.levelRegional') },
          ]}
        />
        <FormInput label={t('kpiCorp.fApplies')} value={f.applies_to ?? ''} onChangeText={(v) => set('applies_to', orNull(v))} multiline />
        <FormInput label={t('kpiCorp.colUnit')} value={f.measure ?? ''} onChangeText={(v) => set('measure', orNull(v))} />
        <Text variant="label" tone="muted">{t('kpiCorp.colDirection')}</Text>
        <Segmented
          testID="ind-direction"
          value={f.direction}
          onChange={(v) => set('direction', v)}
          options={[
            { value: 'M' as const, label: t('kpiCorp.directionM') },
            { value: 'L' as const, label: t('kpiCorp.directionL') },
          ]}
        />
        <Text variant="label" tone="muted">{t('kpiCorp.colSource')}</Text>
        <Segmented
          testID="ind-source"
          value={f.source}
          onChange={(v) => set('source', v)}
          options={[
            { value: 'manual' as const, label: t('kpiCorp.sourceManual') },
            { value: 'ijro' as const, label: t('kpiCorp.sourceIjro') },
          ]}
        />
        <Text variant="label" tone="muted">{t('kpiCorp.fAggregate')}</Text>
        <Text variant="caption" tone="subtle">{t('kpiCorp.fAggregateHint')}</Text>
        <Segmented
          testID="ind-aggregate"
          value={f.aggregate}
          onChange={(v) => set('aggregate', v)}
          options={[
            { value: 'sum' as const, label: t('kpiCorp.aggSum') },
            { value: 'avg' as const, label: t('kpiCorp.aggAvg') },
          ]}
        />
        <FormInput label={t('kpiCorp.colOrder')} value={order} onChangeText={setOrder} keyboardType="number-pad" />
        <FormInput label={t('kpiCorp.descTarget')} value={f.target_note ?? ''} onChangeText={(v) => set('target_note', orNull(v))} multiline />
        <FormInput label={t('kpiCorp.descMethod')} value={f.calc_method ?? ''} onChangeText={(v) => set('calc_method', orNull(v))} multiline />
        <View style={styles.flagRow}>
          <Text variant="label" style={styles.flex}>
            {t('kpiCorp.active')}
          </Text>
          <Toggle testID="ind-active" value={f.is_active} onValueChange={(v) => set('is_active', v)} accessibilityLabel={t('kpiCorp.active')} />
        </View>
        <View style={styles.footer}>
          {row && <Button testID="ind-delete" label={t('common.delete')} variant="dangerGhost" onPress={() => void askDelete()} disabled={busy} />}
          <View style={styles.flex} />
          <Button label={t('common.cancel')} variant="neutral" onPress={onClose} disabled={busy} />
          <Button testID="ind-save" label={t('common.save')} onPress={() => void submit()} loading={busy} />
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: 10, paddingBottom: 8 },
  section: { borderWidth: 1, borderRadius: radii.md, padding: 10, gap: 8 },
  person: { gap: 4 },
  personHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
