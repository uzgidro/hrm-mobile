// «Yaratish»: pick the indicator and the owner, then fill the value form. Only pairs this
// caller may write (can_plan || can_fact) and that are not closed are offered.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PickerModal } from '@/components/PickerModal';
import { Button, SelectField, Sheet, Text } from '@/ui';
import { creatableIndicators, creatableOwners, type ListRow } from '../utils';

export function CreateSheet({
  rows,
  onClose,
  onPick,
}: {
  rows: ListRow[];
  onClose: () => void;
  onPick: (r: ListRow) => void;
}) {
  const { t } = useTranslation();
  const [ind, setInd] = useState<number | null>(null);
  const [branch, setBranch] = useState<number | null>(null);
  const [picker, setPicker] = useState<'ind' | 'owner' | null>(null);
  const indicators = useMemo(() => creatableIndicators(rows), [rows]);
  const owners = useMemo(() => (ind == null ? [] : creatableOwners(rows, ind)), [rows, ind]);
  const indicator = indicators.find((i) => i.id === ind) ?? null;
  const picked = owners.find((r) => r.branch_id === branch) ?? null;
  return (
    <Sheet visible onClose={onClose} title={t('kpiCorp.createValue')}>
      <View style={styles.body}>
        <SelectField
          testID="create-indicator"
          label={t('kpiCorp.colIndicatorType')}
          value={indicator?.name}
          placeholder={t('kpiCorp.pickIndicator')}
          onPress={() => setPicker('ind')}
        />
        <SelectField
          testID="create-owner"
          label={t('kpiCorp.colOwner')}
          value={picked?.branch_name}
          placeholder={t('kpiCorp.pickOwner')}
          disabled={ind == null}
          onPress={() => setPicker('owner')}
        />
        {picked?.exists && (
          <Text variant="caption" tone="muted">
            {t('kpiCorp.existsHint')}
          </Text>
        )}
        <View style={styles.footer}>
          <Button label={t('common.cancel')} variant="neutral" onPress={onClose} />
          <Button testID="create-next" label={t('kpiCorp.next')} disabled={!picked} onPress={() => picked && onPick(picked)} />
        </View>
      </View>
      {picker === 'ind' && (
        <PickerModal
          visible
          avatars={false}
          title={t('kpiCorp.pickIndicator')}
          options={indicators.map((i) => ({ value: i.id, label: i.name, subLabel: i.measure ?? undefined }))}
          selected={ind}
          onClose={() => setPicker(null)}
          onSelect={(v) => {
            setInd(v);
            setBranch(null);
            setPicker(null);
          }}
        />
      )}
      {picker === 'owner' && (
        <PickerModal
          visible
          avatars={false}
          title={t('kpiCorp.pickOwner')}
          options={owners.map((r) => ({
            value: r.branch_id,
            label: r.branch_name,
            subLabel: r.exists ? t('kpiCorp.alreadyExists') : undefined,
          }))}
          selected={branch}
          onClose={() => setPicker(null)}
          onSelect={(v) => {
            setBranch(v);
            setPicker(null);
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
});
