// Kitchen: the whole week's menu in one form (3 meals + diet dishes per day), Monday-aligned weeks with navigation.
// The registrar edits it too; the view-only chairman only reads it.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Card, IconButton, PageHeader, Screen, Text } from '@/ui';
import { usePutMenu } from '../api/mutations';
import { useCopyMenu } from '../api/care2';
import { isMissingEndpoint } from '../simple/utils';
import { menuQuery } from '../api/queries';
import { ErrorLine } from '../components/forms';
import { Denied, QueryBlock, useSanAccess, useSanReadOnly } from '../components/common';
import { useWeekdayNames } from '../components/sections2/kit';
import { FeatureOff } from '../components/sections1/shared';
import { useSanFeatures } from '../utils/features';
import { DietDishesEditor, useDietChoices } from '../components/DietDishesEditor';
import type { MenuDay, MenuDietItem } from '../types';
import { addDays, fmtDate, sanErrorInfo, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { mealLabel, mondayOf, weekdayIndex } from '../utils/staffParity';
import { useSingleFlight } from '../simple/useSingleFlight';

const DAYS = 7;

export default function MenuWeekScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('kitchen', 'registrar');
  const { on, loaded } = useSanFeatures();
  const [start, setStart] = useState(() => mondayOf(todayIso()));
  const q = useQuery(menuQuery(start, DAYS, allowed));
  const [dirty, setDirty] = useState(false);
  const goWeek = async (next: string) => {
    if (next === start) return;
    if (dirty && !(await confirm({ title: t('sanFlow.menu.leaveTitle'), message: t('sanFlow.menu.leaveText'), confirmLabel: t('sanFlow.menu.leaveYes'), cancelLabel: t('common.cancel') }))) return;
    setDirty(false);
    setStart(next);
  };
  const readOnly = useSanReadOnly();
  const copy = useCopyMenu();
  const flight = useSingleFlight();
  // An older server has no copy route: the button disappears after the first 404/405.
  const [copyOff, setCopyOff] = useState(false);
  // Last week's dishes into this week; a week that already has dishes is replaced only after the user agrees.
  const copyLast = () =>
    flight.run(async () => {
      const body = { source: addDays(start, -DAYS), target: start, days: DAYS };
      try {
        await copy.mutateAsync(body);
      } catch (e) {
        const info = sanErrorInfo(e);
        if (info.code !== 'menu_not_empty') {
          if (isMissingEndpoint(e)) setCopyOff(true);
          else toast.error(sanErrorMessage(e, t('errors.generic')));
          return;
        }
        const days = Array.isArray(info.params.days) ? (info.params.days as string[]).map((d) => fmtDate(d)).join(', ') : '';
        if (!(await confirm({ title: t('sanDay.menuCopy.askTitle'), message: t('sanDay.menuCopy.askText', { days }), confirmLabel: t('sanDay.menuCopy.replace'), cancelLabel: t('common.cancel'), destructive: true }))) return;
        try {
          await copy.mutateAsync({ ...body, overwrite: true });
        } catch (e2) {
          toast.error(sanErrorMessage(e2, t('errors.generic')));
          return;
        }
      }
      // The form shows the copied week (an untouched form follows fresh data).
      setDirty(false);
      toast.success(t('sanDay.menuCopy.done'));
    });
  if (!allowed) return <Denied />;
  if (loaded && !on('kitchen_menu')) return <FeatureOff />;
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} testID="sanatorium-menu-screen">
      <PageHeader title={t('sanatorium.weekMenu')} subtitle={`${fmtDate(start)} – ${fmtDate(addDays(start, DAYS - 1))}`} />
      <View style={styles.nav}>
        <IconButton icon="chevronLeft" tone="soft" accessibilityLabel={t('sanatorium.prevWeek')} onPress={() => void goWeek(addDays(start, -DAYS))} testID="menu-prev" />
        <Button label={t('sanatorium.thisWeek')} variant="ghost" size="sm" onPress={() => void goWeek(mondayOf(todayIso()))} testID="menu-this-week" />
        <IconButton icon="chevronRight" tone="soft" accessibilityLabel={t('sanatorium.nextWeek')} onPress={() => void goWeek(addDays(start, DAYS))} testID="menu-next" />
      </View>
      {!readOnly && !copyOff && (
        <View style={styles.copy}>
          <Button testID="menu-copy-last" label={t('sanDay.menuCopy.button')} icon="refresh" variant="soft" full loading={copy.isPending || flight.pending} onPress={() => void copyLast()} />
        </View>
      )}
      <QueryBlock query={q}>{(days) => <WeekForm key={start} start={start} days={days} dirty={dirty} onDirty={setDirty} />}</QueryBlock>
    </Screen>
  );
}

type Cell = { dishes: string; items: MenuDietItem[] };
type Draft = Record<string, Cell>; // key = `${date}|${meal}`

function WeekForm({ start, days, dirty, onDirty }: { start: string; days: MenuDay[]; dirty: boolean; onDirty: (v: boolean) => void }) {
  const { t, i18n } = useTranslation();
  const sp = useSpeech(start);
  const save = usePutMenu();
  const flight = useSingleFlight();
  const readOnly = useSanReadOnly();
  const wd = useWeekdayNames();
  const choices = useDietChoices(true);
  // The configured meals (settings); every day of the answer carries the same list.
  const meals = days[0]?.meals ?? [];
  const dates = Array.from({ length: DAYS }, (_, i) => addDays(start, i));
  const fromDays = (): Draft => {
    const d: Draft = {};
    for (const date of dates) for (const m of meals) d[`${date}|${m.meal}`] = { dishes: '', items: [] };
    for (const day of days) {
      for (const m of day.meals) {
        // An old row with only the single `diet_dishes` text shows it as the "any diet" entry.
        const items = m.diet_items ?? (m.diet_dishes ? [{ diet_id: null, dishes: m.diet_dishes }] : []);
        d[`${day.date}|${m.meal}`] = { dishes: m.dishes ?? '', items: items.map((x) => ({ ...x })) };
      }
    }
    return d;
  };
  const [draft, setDraft] = useState<Draft>(fromDays);
  // Fresh server data replaces only an untouched form: what is being typed survives a refresh.
  const seen = JSON.stringify(days);
  const [shown, setShown] = useState(seen);
  if (seen !== shown && !dirty) {
    setShown(seen);
    setDraft(fromDays());
  }
  const [error, setError] = useState<string | null>(null);
  const set = (key: string, patch: Partial<Cell>) => {
    onDirty(true);
    setDraft((d) => ({ ...d, [key]: { ...d[key]!, ...patch } }));
  };

  const submit = async () => {
    try {
      await save.mutateAsync(
        dates.flatMap((date) =>
          meals.map((m) => {
            const c = draft[`${date}|${m.meal}`]!;
            return { menu_date: date, meal: m.meal, dishes: c.dishes.trim(), diet_items: c.items.map((x) => ({ diet_id: x.diet_id, dishes: x.dishes.trim() })).filter((x) => x.dishes) };
          }),
        ),
      );
      setError(null);
      onDirty(false);
      toast.success(t('sanatorium.menuSaved'));
      // Opened by a link (no history): fall back to the kitchen.
      if (router.canGoBack()) router.back();
      else router.replace('/sanatorium-kitchen');
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.stack}>
      {dates.map((date) => (
        <Card key={date} testID={`week-${date}`}>
          <Text variant="heading" style={styles.dayTitle}>{`${wd[weekdayIndex(date)] ?? ''} · ${fmtDate(date)}${date === todayIso() ? ` · ${t('sanatorium.today')}` : ''}`}</Text>
          {meals.map((x) => {
            const m = x.meal;
            const name = mealLabel(x, i18n.language, (k) => t(`sanatorium.meal.${k}`));
            return (
              <View key={m}>
                <MicInput speech={readOnly ? undefined : sp} field={`dishes-${date}-${m}`} label={x.time ? `${name} · ${x.time}` : name} value={draft[`${date}|${m}`]!.dishes} onChangeText={(v) => (readOnly ? undefined : set(`${date}|${m}`, { dishes: v }))} multiline maxLength={2000} testID={`wk-${date}-${m}`} />
                <DietDishesEditor speech={sp} mealName={name} items={draft[`${date}|${m}`]!.items} choices={choices} readOnly={readOnly} onChange={(items) => set(`${date}|${m}`, { items })} testID={`wk-diet-${date}-${m}`} />
              </View>
            );
          })}
        </Card>
      ))}
      <ErrorLine message={error} />
      {!readOnly && <Button testID="week-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  dayTitle: { marginBottom: 6 },
  copy: { marginBottom: 10 },
});
