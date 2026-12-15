// Bulk edit of the selected rows (web `BulkEditDialog`): tick the fields to change, optionally move a price by
// a percent / amount, check the result without saving (dry run), then save. Only ticked fields are sent.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Sheet, Text } from '@/ui';
import { dietsQuery, orgsQuery, packagesQuery } from '../api/sections2';
import { pickText } from '../utils/sections2';
import { staffQuery } from '../api/queries';
import { ChoiceField, DateField, ErrorLine, SwitchRow } from '../components/forms';
import { TimeField } from '../components/TimeField';
import { BULK_PART, bulkErrorText, isLostAnswer, isStillRunning, newOpId, runBulkParts, useRefreshSan } from './api';
import { BULK_FIELDS, PRICE_FIELDS, buildChanges, type BulkField, type FieldValue } from './fields';
import type { BulkEntity, BulkResult } from './types';

export function BulkEditSheet({ entity, ids, onClose, onDone }: { entity: BulkEntity; ids: number[]; onClose: () => void; onDone: (failedIds: number[]) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible onClose={onClose} title={t('sanBulk.edit.title', { count: ids.length })} scroll>
      <Form entity={entity} ids={ids} onClose={onClose} onDone={onDone} />
    </Sheet>
  );
}

function RefChoice({ field, value, onChange }: { field: BulkField; value: number | null; onChange: (v: number | null) => void }) {
  const { t } = useTranslation();
  const ref = field.ref;
  const orgs = useQuery(orgsQuery('', false, ref === 'organization'));
  const pkgs = useQuery(packagesQuery(false, ref === 'package'));
  const diets = useQuery(dietsQuery(false, ref === 'diet'));
  const staff = useQuery(staffQuery(ref === 'doctor' || ref === 'nurse'));
  const lang = useTranslation().i18n.language;
  const { options, loading } = useMemo(() => {
    if (ref === 'organization') return { options: (orgs.data ?? []).map((o) => ({ value: o.id, label: o.name })), loading: orgs.isPending };
    if (ref === 'package') return { options: (pkgs.data ?? []).map((p) => ({ value: p.id, label: pickText(p as never, 'name', lang) })), loading: pkgs.isPending };
    if (ref === 'diet') return { options: (diets.data ?? []).map((d) => ({ value: d.id, label: `${d.code} · ${pickText(d as never, 'name', lang)}` })), loading: diets.isPending };
    const want = ref === 'doctor' ? 'is_doctor' : 'is_nurse';
    return { options: (staff.data ?? []).filter((s) => s.is_active && s[want]).map((s) => ({ value: s.id, label: s.full_name })), loading: staff.isPending };
  }, [ref, orgs.data, orgs.isPending, pkgs.data, pkgs.isPending, diets.data, diets.isPending, staff.data, staff.isPending, lang]);
  return <ChoiceField label={t('sanBulk.value')} value={value} options={options} noneLabel={t('sanBulk.clearValue')} loading={loading} onChange={onChange} testID={`bulk-val-${field.key}`} />;
}

function FieldInput({ field, s, set }: { field: BulkField; s: FieldValue; set: (v: FieldValue['value']) => void }) {
  const { t } = useTranslation();
  const id = `bulk-val-${field.key}`;
  switch (field.kind) {
    case 'bool':
      return <SwitchRow label={t('sanBulk.valueOn')} value={s.value === true} onChange={set} testID={id} />;
    case 'text':
      return <FormInput label={t('sanBulk.value')} value={String(s.value ?? '')} onChangeText={set} placeholder={t('sanBulk.textClearHint')} testID={id} />;
    case 'int':
      return <FormInput label={t('sanBulk.value')} value={String(s.value ?? '')} onChangeText={set} keyboardType="number-pad" testID={id} />;
    case 'money':
      return <FormInput label={t('sanBulk.value')} value={String(s.value ?? '')} onChangeText={set} keyboardType="decimal-pad" testID={id} />;
    case 'date':
      return <DateField label={t('sanBulk.value')} value={typeof s.value === 'string' ? s.value : null} onChange={set} testID={id} />;
    case 'time':
      return <TimeField label={t('sanBulk.value')} value={String(s.value ?? '')} onChange={set} testID={id} />;
    case 'choice':
      return (
        <ChoiceField
          label={t('sanBulk.value')}
          value={typeof s.value === 'string' ? s.value : null}
          options={(field.options ?? []).map((o) => ({ value: o, label: t(`sanBulk.opt.${field.key}.${o}`) }))}
          onChange={set}
          testID={id}
        />
      );
    default:
      return <RefChoice field={field} value={typeof s.value === 'number' ? s.value : null} onChange={set} />;
  }
}

function Form({ entity, ids, onClose, onDone }: { entity: BulkEntity; ids: number[]; onClose: () => void; onDone: (failedIds: number[]) => void }) {
  const { t } = useTranslation();
  const refresh = useRefreshSan();
  const fields = BULK_FIELDS[entity] ?? [];
  const priceFields = PRICE_FIELDS[entity] ?? [];
  const [state, setState] = useState<Record<string, FieldValue>>({});
  const [priceOn, setPriceOn] = useState(false);
  const [pField, setPField] = useState<string>(priceFields[0] ?? '');
  const [pMode, setPMode] = useState<'percent' | 'amount'>('percent');
  const [pValue, setPValue] = useState('');
  const [pRound, setPRound] = useState('');
  const [result, setResult] = useState<BulkResult | null>(null);
  // One id per 500-id part, made again after any change of the form (a repeat of the SAME form reuses them).
  const [opIds, setOpIds] = useState<string[]>(() => Array.from({ length: Math.ceil(ids.length / BULK_PART) }, newOpId));
  const [lost, setLost] = useState(false);
  const [running, setRunning] = useState(false);
  // Any change of the form drops the old check and its operation ids: Save is off until the new check ran.
  const reset = () => {
    setResult(null);
    setLost(false);
    setOpIds(Array.from({ length: Math.ceil(ids.length / BULK_PART) }, newOpId));
  };
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const touch = (key: string, on: boolean) => setState((x) => ({ ...x, [key]: { value: x[key]?.value ?? null, on } }));
  const setVal = (key: string, value: FieldValue['value']) => {
    reset();
    setState((x) => ({ ...x, [key]: { on: true, value } }));
  };

  const built = buildChanges(fields, state);
  const pNum = Number(pValue.replace(',', '.'));
  const priceBad = priceOn && (pValue.trim() === '' || !Number.isFinite(pNum) || (pMode === 'amount' ? false : pNum <= -100));
  const clash = priceOn && pField in built.changes;
  const touched = Object.keys(built.changes).length + (priceOn ? 1 : 0);
  // The reason a button is off is always printed under it.
  const reason = touched === 0 ? t('sanBulk.edit.nothing') : built.error ? t('sanBulk.edit.badValue', { field: t(`sanBulk.f.${built.error}`) }) : priceBad ? t('sanBulk.edit.badPrice') : clash ? t('sanBulk.edit.priceClash') : null;

  const body = (dry: boolean) => ({
    changes: built.changes,
    dry_run: dry,
    ...(priceOn ? { price_change: { field: pField, mode: pMode, value: pNum, ...(pRound.trim() && Number(pRound) > 0 ? { round_to: Number(pRound) } : {}) } } : {}),
  });
  const run = async (dry: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await runBulkParts(entity, body(dry), ids, opIds);
      setLost(false);
      setResult(r);
      if (!dry) {
        setSaved(true);
        refresh();
        toast.success(t('sanBulk.edit.done', { count: r.succeeded }));
        onDone(r.results.filter((x) => !x.ok && x.id !== null).map((x) => x.id as number));
      }
    } catch (e) {
      // No answer: the write may or may not have happened. Repeating with the same ids is safe.
      if (!dry && (isLostAnswer(e) || isStillRunning(e))) {
        setLost(true);
        setRunning(isStillRunning(e));
      }
      else setError(bulkErrorText(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  const checked = !!result && !saved;
  return (
    <View style={styles.body} testID="bulk-edit-sheet">
      {!saved && !lost && <Text variant="caption" tone="muted">{t('sanBulk.edit.intro')}</Text>}
      {!saved && !lost &&
        fields.map((fd) => {
          const s = state[fd.key] ?? { on: false, value: null };
          return (
            <Card key={fd.key} testID={`bulk-field-${fd.key}`}>
              <SwitchRow label={t(`sanBulk.f.${fd.key}`)} value={s.on} onChange={(v) => { reset(); touch(fd.key, v); }} testID={`bulk-on-${fd.key}`} />
              {s.on && <FieldInput field={fd} s={s} set={(v) => setVal(fd.key, v)} />}
            </Card>
          );
        })}
      {!saved && !lost && priceFields.length > 0 && (
        <Card testID="bulk-price-card">
          <SwitchRow label={t('sanBulk.price.title')} value={priceOn} onChange={(v) => { reset(); setPriceOn(v); }} testID="bulk-price-on" />
          {priceOn && (
            <View style={styles.gap}>
              {priceFields.length > 1 && (
                <ChoiceField label={t('sanBulk.price.field')} value={pField} options={priceFields.map((k) => ({ value: k, label: t(`sanBulk.f.${k}`) }))} onChange={(v) => { if (v) { reset(); setPField(v); } }} testID="bulk-price-field" />
              )}
              <ChoiceField
                label={t('sanBulk.price.mode')}
                value={pMode}
                options={[{ value: 'percent' as const, label: t('sanBulk.price.percent') }, { value: 'amount' as const, label: t('sanBulk.price.amount') }]}
                onChange={(v) => { if (v) { reset(); setPMode(v); } }}
                testID="bulk-price-mode"
              />
              <FormInput label={t(pMode === 'percent' ? 'sanBulk.price.percentValue' : 'sanBulk.price.amountValue')} value={pValue} onChangeText={(v) => { reset(); setPValue(v); }} keyboardType="numbers-and-punctuation" testID="bulk-price-value" />
              <FormInput label={t('sanBulk.price.round')} value={pRound} onChangeText={(v) => { reset(); setPRound(v); }} keyboardType="number-pad" testID="bulk-price-round" />
              <Text variant="caption" tone="muted">{t('sanBulk.price.hint')}</Text>
            </View>
          )}
        </Card>
      )}
      <ErrorLine message={error} testID="bulk-error" />
      {lost && (
        <View style={styles.gap} testID="bulk-lost">
          <Text variant="caption" tone="danger">{t(running ? 'sanBulk.running' : 'sanBulk.lost')}</Text>
          <Button testID="bulk-repeat" label={t('sanBulk.repeat')} variant="soft" full loading={busy} onPress={() => void run(false)} />
        </View>
      )}
      {result && (
        <View style={styles.gap} testID="bulk-result">
          <View style={styles.pair}>
            <Badge label={`${t('sanBulk.result.ok')}: ${result.succeeded}`} tone="success" />
            {result.failed > 0 && <Badge label={`${t('sanBulk.result.failed')}: ${result.failed}`} tone="danger" />}
            {checked && <Badge label={t('sanBulk.edit.checkedOnly')} tone="info" />}
          </View>
          {result.results.slice(0, 80).map((r) => (
            <Card key={`${r.id}-${r.title}`} testID={`bulk-row-${r.id}`}>
              <Text variant="label">{r.title}</Text>
              {r.changes.map((c) => (
                <Text key={c.key} variant="caption" tone="muted">{`${c.label}: ${c.old ?? '—'} → ${c.new ?? '—'}`}</Text>
              ))}
              {r.ok && r.changes.length === 0 && <Text variant="caption" tone="subtle">{r.message ?? t('sanBulk.edit.noChange')}</Text>}
              {!r.ok && <Text variant="caption" tone="danger">{r.message ?? t('errors.generic')}</Text>}
            </Card>
          ))}
          {result.results.length > 80 && <Text variant="caption" tone="muted">{t('sanBulk.result.more', { count: result.results.length - 80 })}</Text>}
        </View>
      )}
      {saved ? (
        <Button testID="bulk-close" label={t('common.close')} full onPress={onClose} />
      ) : (
        <>
          <Button testID="bulk-check" label={t('sanBulk.edit.check')} variant="soft" full disabled={!!reason} loading={busy && !checked} onPress={() => void run(true)} />
          <Button testID="bulk-save" label={t('sanBulk.edit.save', { count: ids.length })} icon="check" full disabled={!!reason || !checked || (result?.succeeded ?? 0) === 0 || lost} loading={busy && checked} onPress={() => void run(false)} />
          {(reason || !checked || (result?.succeeded ?? 0) === 0) && (
            <Text variant="caption" tone="muted" testID="bulk-reason">
              {reason ?? (!checked ? t('sanBulk.edit.checkFirst') : t('sanBulk.edit.nothingOk'))}
            </Text>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  gap: { gap: 6 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
