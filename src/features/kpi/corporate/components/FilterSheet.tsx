// Verifix КПЭ «Фильтр» (web v2 CorporateFilterModal): owner / indicator type / status multi-selects,
// Natija % range, ID, creator / editor and created / updated date ranges. Applied only on «Qo'llash».
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { DatePickerModal } from '@/components/DatePicker';
import { Icon } from '@/components/Icon';
import { PickerModal } from '@/components/PickerModal';
import { FormInput } from '@/components/FormInput';
import { track } from '@/services/actionLog/queue';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { foldText } from '@/utils/searchFold';
import { Button, SearchField, SelectField, Sheet, Text } from '@/ui';
import { distinctPeople, EMPTY_CORP_FILTER, type CorpFilter, type ListRow } from '../utils';
import type { CorporateIndicator, CorporateStatus } from '../types';

const STATUSES: CorporateStatus[] = ['N', 'I', 'D'];
const numIn = (v: string): number | null => (v.trim() === '' || !Number.isFinite(Number(v.replace(',', '.'))) ? null : Number(v.replace(',', '.')));

function CheckList({
  items,
  picked,
  onChange,
  searchable,
  testID,
}: {
  items: { id: number; label: string }[];
  picked: number[];
  onChange: (next: number[]) => void;
  searchable?: boolean;
  testID?: string;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [q, setQ] = useState('');
  const needle = foldText(q.trim());
  const shown = needle ? items.filter((i) => foldText(i.label).includes(needle)) : items;
  const set = new Set(picked);
  const toggle = (id: number) => onChange(set.has(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  return (
    <View style={[styles.list, { borderColor: c.border }]} testID={testID}>
      {searchable && <SearchField value={q} onChangeText={setQ} placeholder={t('common.search')} />}
      <ScrollView style={styles.listScroll} nestedScrollEnabled keyboardShouldPersistTaps="handled">
        {shown.map((i) => {
          const on = set.has(i.id);
          return (
            <Pressable
              key={i.id}
              testID={`${testID}-${i.id}`}
              onPress={() => toggle(i.id)}
              style={styles.item}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
            >
              <View style={[styles.box, { borderColor: c.brand, backgroundColor: on ? c.brand : 'transparent' }]}>
                {on && <Icon name="check" size={13} color={c.fgOnBrand} />}
              </View>
              <Text variant="body" numberOfLines={2} style={styles.flex}>
                {i.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

type DateKey = 'cfrom' | 'cto' | 'ufrom' | 'uto';

export function FilterSheet({
  value,
  rows,
  indicators,
  onApply,
  onClose,
}: {
  value: CorpFilter;
  rows: ListRow[];
  indicators: CorporateIndicator[];
  onApply: (next: CorpFilter) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [d, setD] = useState<CorpFilter>(value);
  const [pmin, setPmin] = useState(value.pmin == null ? '' : String(value.pmin));
  const [pmax, setPmax] = useState(value.pmax == null ? '' : String(value.pmax));
  const [vid, setVid] = useState(value.vid == null ? '' : String(value.vid));
  const [people, setPeople] = useState<'cby' | 'uby' | null>(null);
  const [date, setDate] = useState<DateKey | null>(null);
  const put = <K extends keyof CorpFilter>(k: K, v: CorpFilter[K]) => setD((p) => ({ ...p, [k]: v }));

  const branches = useMemo(() => {
    const m = new Map<number, string>();
    for (const r of rows) m.set(r.branch_id, r.branch_name);
    return [...m].map(([id, label]) => ({ id, label })).sort((a, b) => a.label.localeCompare(b.label, 'uz'));
  }, [rows]);
  const creators = useMemo(() => distinctPeople(rows, 'created_by'), [rows]);
  const editors = useMemo(() => distinctPeople(rows, 'updated_by'), [rows]);
  const list = people === 'cby' ? creators : editors;
  const fmtDay = (v: string) => (v ? dayjs(v).format('DD.MM.YYYY') : '');

  const clear = () => {
    setD(EMPTY_CORP_FILTER);
    setPmin('');
    setPmax('');
    setVid('');
  };
  const apply = () => {
    track('FILTER', { target: t('kpiCorp.filter') });
    onApply({ ...d, pmin: numIn(pmin), pmax: numIn(pmax), vid: numIn(vid) });
  };

  return (
    <Sheet visible onClose={onClose} scroll title={t('kpiCorp.filter')}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Text variant="label" weight="700">{`${t('kpiCorp.colOwner')}${d.br.length ? ` (${d.br.length})` : ''}`}</Text>
        <CheckList testID="filter-br" items={branches} picked={d.br} onChange={(v) => put('br', v)} searchable />
        <Text variant="label" weight="700">{`${t('kpiCorp.colIndicatorType')}${d.ind.length ? ` (${d.ind.length})` : ''}`}</Text>
        <CheckList
          testID="filter-ind"
          items={indicators.map((i) => ({ id: i.id, label: i.name }))}
          picked={d.ind}
          onChange={(v) => put('ind', v)}
        />
        <Text variant="label" weight="700">{t('kpiCorp.colStatus')}</Text>
        <CheckList
          testID="filter-st"
          items={STATUSES.map((s, i) => ({ id: i, label: t(`kpiCorp.status${s}` as const) }))}
          picked={d.st.map((s) => STATUSES.indexOf(s))}
          onChange={(v) => put('st', v.map((i) => STATUSES[i]!))}
        />
        <Text variant="label" weight="700">{t('kpiCorp.filterResult')}</Text>
        <View style={styles.pair}>
          <View style={styles.flex}>
            <FormInput testID="filter-pmin" label="min" value={pmin} onChangeText={setPmin} keyboardType="decimal-pad" />
          </View>
          <View style={styles.flex}>
            <FormInput testID="filter-pmax" label="max" value={pmax} onChangeText={setPmax} keyboardType="decimal-pad" />
          </View>
        </View>
        <FormInput testID="filter-vid" label={t('kpiCorp.colId')} value={vid} onChangeText={setVid} keyboardType="number-pad" />
        <SelectField testID="filter-cby" label={t('kpiCorp.colCreatedBy')} value={d.cby || t('kpiCorp.filterAll')} onPress={() => setPeople('cby')} />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <SelectField testID="filter-cfrom" label={`${t('kpiCorp.colCreatedAt')} ↓`} value={fmtDay(d.cfrom)} placeholder="—" icon="calendar" onPress={() => setDate('cfrom')} />
          </View>
          <View style={styles.flex}>
            <SelectField testID="filter-cto" label={`${t('kpiCorp.colCreatedAt')} ↑`} value={fmtDay(d.cto)} placeholder="—" icon="calendar" onPress={() => setDate('cto')} />
          </View>
        </View>
        <SelectField testID="filter-uby" label={t('kpiCorp.colUpdatedBy')} value={d.uby || t('kpiCorp.filterAll')} onPress={() => setPeople('uby')} />
        <View style={styles.pair}>
          <View style={styles.flex}>
            <SelectField testID="filter-ufrom" label={`${t('kpiCorp.colUpdatedAt')} ↓`} value={fmtDay(d.ufrom)} placeholder="—" icon="calendar" onPress={() => setDate('ufrom')} />
          </View>
          <View style={styles.flex}>
            <SelectField testID="filter-uto" label={`${t('kpiCorp.colUpdatedAt')} ↑`} value={fmtDay(d.uto)} placeholder="—" icon="calendar" onPress={() => setDate('uto')} />
          </View>
        </View>
        <View style={styles.footer}>
          <Button testID="filter-clear" label={t('kpiCorp.filterClear')} variant="neutral" onPress={clear} />
          <View style={styles.flex} />
          <Button label={t('common.cancel')} variant="neutral" onPress={onClose} />
          <Button testID="filter-apply" label={t('kpiCorp.filterApply')} onPress={apply} />
        </View>
      </ScrollView>
      {people && (
        <PickerModal
          visible
          avatars={false}
          title={people === 'cby' ? t('kpiCorp.colCreatedBy') : t('kpiCorp.colUpdatedBy')}
          options={[{ value: -1, label: t('kpiCorp.filterAll') }, ...list.map((n, i) => ({ value: i, label: n }))]}
          selected={list.indexOf(d[people]) >= 0 ? list.indexOf(d[people]) : -1}
          onClose={() => setPeople(null)}
          onSelect={(i) => {
            put(people, i < 0 ? '' : list[i]!);
            setPeople(null);
          }}
        />
      )}
      {date && (
        <DatePickerModal
          visible
          title={t(date.startsWith('c') ? 'kpiCorp.colCreatedAt' : 'kpiCorp.colUpdatedAt')}
          value={d[date] || null}
          onClose={() => setDate(null)}
          onConfirm={(iso) => put(date, iso)}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: 10, paddingBottom: 8 },
  list: { borderWidth: 1, borderRadius: radii.md, padding: 6, gap: 6 },
  listScroll: { maxHeight: 180 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 4 },
  box: { width: 20, height: 20, borderRadius: 5, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  pair: { flexDirection: 'row', gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
