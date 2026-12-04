// Settings S8: when the doctor receives, how long a visit lasts, meal windows (from / to), check-in/out times.
// Shown only when the server returns these fields (an older server would reject them as unknown keys).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { TimeField } from '../../components/TimeField';
import { toast } from '@/lib/toast';
import { Button, Card, IconButton, Text } from '@/ui';
import { useSaveSettings } from '../../api/mutations';
import { useSanReadOnly } from '../../components/common';
import { ErrorLine, SwitchRow } from '../../components/forms';
import { GUEST_TYPES, type GuestType, type SanSettings } from '../../types';
import { sanErrorMessage } from '../../utils/sanatorium';
import { splitHours, validateVisitSettings } from '../utils';
import { joinWindow, splitWindow, windowValid } from '../../utils/staffParity';
import { useSingleFlight } from '../useSingleFlight';

export const hasVisitSettings = (s: SanSettings | undefined) => s?.exam_slot_min !== undefined;

export function VisitSettings({ s }: { s: SanSettings }) {
  const { t } = useTranslation();
  const save = useSaveSettings();
  const flight = useSingleFlight();
  const readOnly = useSanReadOnly();
  const [from0, to0] = splitHours(s.exam_hours);
  const [from, setFrom] = useState(from0);
  const [to, setTo] = useState(to0);
  const [slot, setSlot] = useState(String(s.exam_slot_min ?? 20));
  const [weekend, setWeekend] = useState(!!s.exam_weekend);
  const [types, setTypes] = useState<GuestType[]>((s.exam_types as GuestType[] | undefined) ?? ['treatment']);
  // The configured meals: names, from / to. The key is internal; a new meal gets the next free "meal_N".
  type MealRow = { key: string; nameUz: string; nameRu: string; from: string; to: string };
  const [meals, setMeals] = useState<MealRow[]>(() =>
    s.meals?.length
      ? s.meals.map((m) => { const [from, to] = splitWindow(m.time); return { key: m.key, nameUz: m.name_uz, nameRu: m.name_ru ?? '', from, to }; })
      : (['breakfast', 'lunch', 'dinner'] as const).map((k) => { const [from, to] = splitWindow(s.meal_times?.[k]); return { key: k, nameUz: t(`sanatorium.meal.${k}`), nameRu: '', from, to }; }),
  );
  const setMeal = (i: number, patch: Partial<MealRow>) => setMeals((p) => p.map((m, j) => (j === i ? { ...m, ...patch } : m)));
  const addMeal = () => setMeals((p) => {
    let n = p.length + 1;
    while (p.some((m) => m.key === `meal_${n}`)) n += 1;
    return [...p, { key: `meal_${n}`, nameUz: '', nameRu: '', from: '', to: '' }];
  });
  const [cin, setCin] = useState(s.checkin_time ?? '');
  const [cout, setCout] = useState(s.checkout_time ?? '');
  const [error, setError] = useState<string | null>(null);
  const toggle = (g: GuestType) => setTypes((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));
  const submit = async () => {
    const mealsOk = meals.length > 0 && meals.every((m) => !!m.nameUz.trim() && !!m.from && windowValid(m.from, m.to));
    const bad = validateVisitSettings({ from, to, slot, meals: meals.map((m) => joinWindow(m.from, m.to)).filter((x): x is string => !!x), checkin: cin, checkout: cout });
    if (bad) return setError(t(`sanSimple.val.${bad}`));
    if (!mealsOk) return setError(t('sanSimple.val.meal_time'));
    try {
      await save.mutateAsync({
        exam_hours: `${from.trim()}-${to.trim()}`,
        exam_slot_min: Number.parseInt(slot, 10),
        exam_weekend: weekend,
        exam_types: types,
        meals: meals.map((m) => ({ key: m.key, name_uz: m.nameUz.trim(), name_ru: m.nameRu.trim() || null, time: joinWindow(m.from, m.to) })),
        checkin_time: cin.trim(),
        checkout_time: cout.trim(),
      });
      setError(null);
      toast.success(t('sanatorium.saved'));
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <Card testID="settings-visit">
      <Text variant="heading">{t('sanSimple.set.examTitle')}</Text>
      <View style={styles.row}>
        <View style={styles.flex}><TimeField label={t('sanSimple.set.from')} value={from} onChange={setFrom} testID="set-exam-from" /></View>
        <View style={styles.flex}><TimeField label={t('sanSimple.set.to')} value={to} onChange={setTo} testID="set-exam-to" /></View>
      </View>
      <FormInput label={t('sanSimple.set.slot')} value={slot} onChangeText={setSlot} keyboardType="number-pad" maxLength={3} testID="set-slot" />
      <SwitchRow label={t('sanSimple.set.weekend')} value={weekend} onChange={setWeekend} testID="set-weekend" />
      <Text variant="label" tone="muted">{t('sanSimple.set.types')}</Text>
      {GUEST_TYPES.map((g) => (
        <SwitchRow key={g} label={t(`sanatorium.guestType.${g}`)} value={types.includes(g)} onChange={() => toggle(g)} testID={`set-type-${g}`} />
      ))}
      <Text variant="heading">{t('sanSimple.set.mealsTitle')}</Text>
      <Text variant="caption" tone="muted">{t('sanSimple.set.mealsHint')}</Text>
      {meals.map((m, i) => (
        <View key={m.key}>
          <FormInput label={t('sanSimple.set.mealNameUz')} value={m.nameUz} onChangeText={(v) => setMeal(i, { nameUz: v })} maxLength={60} testID={`set-meal-${m.key}-name`} />
          <FormInput label={t('sanSimple.set.mealNameRu')} value={m.nameRu} onChangeText={(v) => setMeal(i, { nameRu: v })} maxLength={60} testID={`set-meal-${m.key}-name-ru`} />
          <View style={styles.row}>
            <View style={styles.flex}><TimeField label={t('sanSimple.set.from')} value={m.from} onChange={(v) => setMeal(i, { from: v })} testID={`set-meal-${m.key}-from`} /></View>
            <View style={styles.flex}><TimeField optional label={t('sanSimple.set.to')} value={m.to} onChange={(v) => setMeal(i, { to: v })} testID={`set-meal-${m.key}-to`} /></View>
            {meals.length > 1 && !readOnly && <IconButton icon="trash" tone="soft" accessibilityLabel={t('sanSimple.set.removeMeal')} onPress={() => setMeals((p) => p.filter((_, j) => j !== i))} testID={`set-meal-${m.key}-del`} />}
          </View>
        </View>
      ))}
      {!readOnly && meals.length < 8 && <Button label={t('sanSimple.set.addMeal')} variant="soft" icon="plus" onPress={addMeal} testID="set-meal-add" />}
      <Text variant="heading">{t('sanSimple.set.stayTitle')}</Text>
      <View style={styles.row}>
        <View style={styles.flex}><TimeField label={t('sanSimple.set.checkin')} value={cin} onChange={setCin} testID="set-checkin" /></View>
        <View style={styles.flex}><TimeField label={t('sanSimple.set.checkout')} value={cout} onChange={setCout} testID="set-checkout" /></View>
      </View>
      <ErrorLine message={error} testID="visit-error" />
      {!readOnly && <Button testID="visit-save" label={t('common.save')} full loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 8 }, flex: { flex: 1 } });
