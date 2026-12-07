// «Qiziqish bildirgan shaxslar» of ONE KPI (Verifix «Заинтересованные лица» tab of the КПЭ form).
// «O'zgartirish» opens everything — plan, fact, status, delete and this list; a person without any
// flag is an observer. Controlled: the value sheet loads the list and saves it with the form.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useEmployeeOptionsPicker } from '@/lib/useInfinitePicker';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { PickerModal } from '@/components/PickerModal';
import { Button, IconButton, Skeleton, Text, Toggle } from '@/ui';
import { hasNoFlag } from '../utils';
import type { CorporateStakeholder } from '../types';

const FLAGS = [
  ['can_edit', 'stakeEdit'],
  ['can_fact', 'stakeFact'],
  ['can_status', 'stakeStatus'],
] as const;

export function StakeholdersSection({
  people,
  loading,
  readOnly,
  error,
  onChange,
}: {
  people: CorporateStakeholder[];
  loading: boolean;
  readOnly: boolean;
  error?: string | null;
  onChange: (next: CorporateStakeholder[]) => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [picking, setPicking] = useState(false);
  const [search, setSearch] = useState('');
  // Organisation-wide: a stakeholder may be from any branch.
  const candidates = useEmployeeOptionsPicker(search, { enabled: picking });
  const patch = (id: number, p: Partial<CorporateStakeholder>) =>
    onChange(people.map((x) => (x.employee_id === id ? { ...x, ...p } : x)));

  return (
    <View style={[styles.section, { borderColor: c.border }]} testID="stakeholders">
      <Text variant="label" weight="700">
        {t('kpiCorp.stakeholders')}
      </Text>
      <Text variant="caption" tone="muted">
        {t('kpiCorp.stakeholdersHint')}
      </Text>
      {loading ? (
        <Skeleton height={60} />
      ) : people.length === 0 && readOnly ? (
        <Text variant="body" tone="subtle">
          —
        </Text>
      ) : (
        people.map((p) => (
          <View key={p.employee_id} style={styles.person} testID={`stake-${p.employee_id}`}>
            <View style={styles.personHead}>
              <Text variant="label" weight="600" style={styles.flex}>
                {p.employee_name ?? `#${p.employee_id}`}
              </Text>
              {!readOnly && (
                <IconButton
                  icon="close"
                  accessibilityLabel={t('kpiCorp.stakeRemove')}
                  onPress={() => onChange(people.filter((x) => x.employee_id !== p.employee_id))}
                />
              )}
            </View>
            {FLAGS.map(([flag, key]) => (
              <View key={flag} style={styles.flagRow}>
                <Text variant="caption" style={styles.flex}>
                  {t(`kpiCorp.${key}` as const)}
                </Text>
                <Toggle
                  testID={`stake-${p.employee_id}-${flag}`}
                  value={p[flag]}
                  disabled={readOnly}
                  onValueChange={(v) => patch(p.employee_id, { [flag]: v })}
                  accessibilityLabel={`${p.employee_name ?? ''} — ${t(`kpiCorp.${key}` as const)}`}
                />
              </View>
            ))}
          </View>
        ))
      )}
      {!readOnly && (
        <Button testID="stake-add" label={t('kpiCorp.stakeAdd')} icon="plus" variant="soft" size="sm" onPress={() => setPicking(true)} />
      )}
      {people.some(hasNoFlag) && (
        <Text variant="caption" tone="subtle">
          {t('kpiCorp.stakeNoFlag')}
        </Text>
      )}
      {!!error && (
        <Text variant="caption" tone="danger">
          {error}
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
            if (e && !people.some((x) => x.employee_id === id)) {
              onChange([
                ...people,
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

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { borderWidth: 1, borderRadius: radii.md, padding: 10, gap: 8 },
  person: { gap: 4 },
  personHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flagRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
