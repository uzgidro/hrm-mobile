// Create / edit form of a corporate indicator (v2 IndicatorModal) with the «Qiziqish bildirgan
// shaxslar» section: people who work this indicator for every branch without the screen's edit
// grant. Stakeholders are saved together with the form (only when changed).
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useEmployeeOptionsPicker } from '@/lib/useInfinitePicker';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { Button, IconButton, Segmented, Sheet, Skeleton, Text, Toggle } from '@/ui';
import {
  useCreateCorporateIndicator,
  useDeleteCorporateIndicator,
  useSaveCorporateStakeholders,
  useUpdateCorporateIndicator,
} from '../api/mutations';
import { corporateStakeholdersQuery } from '../api/queries';
import { EMPTY_INDICATOR, hasNoFlag } from '../utils';
import type { CorporateIndicator, CorporateIndicatorInput, CorporateStakeholder } from '../types';

const FLAGS = [
  ['can_edit', 'stakeEdit'],
  ['can_fact', 'stakeFact'],
  ['can_status', 'stakeStatus'],
] as const;

const orNull = (v: string): string | null => (v.trim() === '' ? null : v);

function Stakeholders({ indicatorId, onChange }: { indicatorId: number; onChange: (next: CorporateStakeholder[]) => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const q = useQuery(corporateStakeholdersQuery(indicatorId));
  const [people, setPeople] = useState<CorporateStakeholder[] | null>(null);
  const [seen, setSeen] = useState<CorporateStakeholder[] | undefined>(undefined);
  if (q.data && q.data !== seen) {
    setSeen(q.data);
    setPeople(q.data);
  }
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  // Organisation-wide: a stakeholder may be from any branch.
  const candidates = useEmployeeOptionsPicker(search, { enabled: picking });
  const list = people ?? [];
  const update = (next: CorporateStakeholder[]) => {
    setPeople(next);
    onChange(next);
  };
  const patch = (id: number, p: Partial<CorporateStakeholder>) =>
    update(list.map((x) => (x.employee_id === id ? { ...x, ...p } : x)));

  return (
    <View style={[styles.section, { borderColor: c.border }]} testID="stakeholders">
      <Text variant="label" weight="700">
        {t('kpiCorp.stakeholders')}
      </Text>
      <Text variant="caption" tone="muted">
        {t('kpiCorp.stakeholdersHint')}
      </Text>
      {q.isLoading ? (
        <Skeleton height={60} />
      ) : (
        list.map((p) => (
          <View key={p.employee_id} style={styles.person} testID={`stake-${p.employee_id}`}>
            <View style={styles.personHead}>
              <Text variant="label" weight="600" style={styles.flex}>
                {p.employee_name ?? `#${p.employee_id}`}
              </Text>
              <IconButton
                icon="close"
                accessibilityLabel={t('kpiCorp.stakeRemove')}
                onPress={() => update(list.filter((x) => x.employee_id !== p.employee_id))}
              />
            </View>
            {FLAGS.map(([flag, key]) => (
              <View key={flag} style={styles.flagRow}>
                <Text variant="caption" style={styles.flex}>
                  {t(`kpiCorp.${key}` as const)}
                </Text>
                <Toggle
                  testID={`stake-${p.employee_id}-${flag}`}
                  value={p[flag]}
                  onValueChange={(v) => patch(p.employee_id, { [flag]: v })}
                  accessibilityLabel={`${p.employee_name ?? ''} — ${t(`kpiCorp.${key}` as const)}`}
                />
              </View>
            ))}
          </View>
        ))
      )}
      <Button testID="stake-add" label={t('kpiCorp.stakeAdd')} icon="plus" variant="soft" size="sm" onPress={() => setPicking(true)} />
      {list.some(hasNoFlag) && (
        <Text variant="caption" style={{ color: c.warning }}>
          {t('kpiCorp.stakeNoFlag')}
        </Text>
      )}
      {picking && (
        <PickerModal
          visible
          title={t('kpiCorp.stakeEmployee')}
          loading={candidates.loading}
          loadingMore={candidates.loadingMore}
          onEndReached={candidates.onEndReached}
          options={candidates.rows.map((e) => ({
            value: e.id,
            label: e.legal_name || `#${e.id}`,
            subLabel: e.job_position_name ?? undefined,
            photo: e.photo_path,
          }))}
          selected={null}
          onSearchChange={setSearch}
          onClose={() => setPicking(false)}
          onSelect={(id) => {
            const e = candidates.rows.find((r) => r.id === id);
            if (e && !list.some((x) => x.employee_id === id)) {
              update([
                ...list,
                { employee_id: id, employee_name: e.legal_name, can_edit: false, can_fact: true, can_status: false },
              ]);
            }
            setPicking(false);
          }}
        />
      )}
    </View>
  );
}

export function IndicatorSheet({ row, onClose }: { row: CorporateIndicator | null; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateCorporateIndicator();
  const update = useUpdateCorporateIndicator();
  const remove = useDeleteCorporateIndicator();
  const saveStake = useSaveCorporateStakeholders();
  const [f, setF] = useState<CorporateIndicatorInput>(() => {
    if (!row) return EMPTY_INDICATOR;
    const { id: _id, ...rest } = row;
    void _id;
    return rest;
  });
  const [order, setOrder] = useState(String(row?.order_no ?? 0));
  const [tried, setTried] = useState(false);
  const [people, setPeople] = useState<CorporateStakeholder[] | null>(null);
  const set = <K extends keyof CorporateIndicatorInput>(k: K, v: CorporateIndicatorInput[K]) => setF((p) => ({ ...p, [k]: v }));
  const nameBad = tried && !f.name.trim();
  const busy = create.isPending || update.isPending || saveStake.isPending || remove.isPending;

  const submit = async () => {
    setTried(true);
    if (!f.name.trim()) return;
    const body = { ...f, name: f.name.trim(), order_no: Number(order) || 0 };
    try {
      if (row) {
        if (people) await saveStake.mutateAsync({ id: row.id, items: people });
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
        {row && <Stakeholders indicatorId={row.id} onChange={setPeople} />}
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
