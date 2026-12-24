// Kitchen: arrivals / departures strip, headcounts, the eating list and the menu (view + a simple day editor).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Button, Card, PageHeader, Screen, Segmented, Sheet, Text } from '@/ui';
import { usePutMenu } from '../api/mutations';
import { menuQuery, sanKeys } from '../api/queries';
import { Denied, QueryBlock, useSanAccess, useSanReadOnly } from '../components/common';
import { FeatureOff } from '../components/sections1/shared';
import { KitchenCounts, KitchenFlowStrip, KitchenToday } from '../components/KitchenParts';
import { KitchenDietView } from '../components/sections2/DietParts';
import { useSanFeatures } from '../utils/features';
import { DietDishesEditor, useDietChoices } from '../components/DietDishesEditor';
import type { MenuDay, MenuDietItem, MenuMeal } from '../types';
import { mealLabel } from '../utils/staffParity';
import { fmtDate, sanErrorMessage, todayIso } from '../utils/sanatorium';
import { useSingleFlight } from '../simple/useSingleFlight';

type Seg = 'counts' | 'today' | 'menu' | 'diets';

export default function KitchenScreen() {
  const { t, i18n } = useTranslation();
  // The registrar (and the view-only chairman) opens the kitchen too, as on the web.
  const allowed = useSanAccess('kitchen', 'registrar');
  const readOnly = useSanReadOnly();
  const { on, loaded } = useSanFeatures();
  const [seg, setSeg] = useState<Seg>('counts');
  const today = todayIso();
  const menu = useQuery(menuQuery(today, 7, allowed && seg === 'menu'));
  const viewChoices = useDietChoices(allowed && seg === 'menu');
  const [editing, setEditing] = useState<MenuDay | null>(null);
  const dietOn = useSanFeatures().on('diet');
  const qc = useQueryClient();
  const [spin, setSpin] = useState(false);
  // Pull to refresh reloads whatever tab is open (they all live under the sanatorium query key).
  const refresh = async () => {
    setSpin(true);
    try {
      await qc.invalidateQueries({ queryKey: sanKeys.all });
    } finally {
      setSpin(false);
    }
  };
  if (!allowed) return <Denied />;
  if (loaded && !on('kitchen_menu')) return <FeatureOff />;
  const dietSeg = seg === 'diets';

  return (
    <Screen gap={12} refreshing={spin} onRefresh={() => void refresh()} testID="sanatorium-kitchen-screen">
      <PageHeader title={t('sanatorium.nav.kitchen')} subtitle={fmtDate(today)} />
      <KitchenFlowStrip enabled />
      <Segmented
        testID="kitchen-seg"
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'counts', label: t('sanatorium.counts') },
          { value: 'today', label: t('sanatorium.eatingToday') },
          { value: 'menu', label: t('sanatorium.menu') },
          ...(dietOn ? [{ value: 'diets' as const, label: t('sanatorium.s2.diets') }] : []),
        ]}
      />
      <View style={styles.body}>
        {dietSeg && <KitchenDietView />}
        {seg === 'counts' && <KitchenCounts enabled />}
        {seg === 'today' && <KitchenToday enabled />}
        {seg === 'menu' && !readOnly && <Button testID="menu-week" label={t('sanatorium.editWeek')} icon="edit" variant="soft" full onPress={() => router.push('/sanatorium-menu')} />}
        {seg === 'menu' && (
          <QueryBlock query={menu}>
            {(days) => (
              <View style={styles.stack}>
                {days.map((d) => (
                  <Card key={d.date} testID={`menu-${d.date}`}>
                    <View style={styles.row}>
                      <Text variant="heading" style={styles.flex}>{fmtDate(d.date)}</Text>
                      {!readOnly && <Button label={t("sanatorium.edit")} variant="soft" size="sm" icon="edit" onPress={() => setEditing(d)} testID={`menu-edit-${d.date}`} />}
                    </View>
                    {d.meals.map((x) => (
                      <View key={x.meal} style={styles.meal}>
                        <Text variant="label" tone="brand">{mealLabel(x, i18n.language, (k) => t(`sanatorium.meal.${k}`))}{x.time ? ` · ${x.time}` : ''}</Text>
                        <Text variant="body">{x.dishes || '—'}</Text>
                        {dietItems(x).map((it) => (
                          <Text key={String(it.diet_id)} variant="caption" tone="muted">{`${viewChoices.find((c) => c.id === it.diet_id)?.label ?? t('sanatorium.diet')}: ${it.dishes}`}</Text>
                        ))}
                      </View>
                    ))}
                  </Card>
                ))}
              </View>
            )}
          </QueryBlock>
        )}
      </View>
      <MenuEditor day={editing} onClose={() => setEditing(null)} />
    </Screen>
  );
}

type Draft = Record<string, { dishes: string; items: MenuDietItem[] }>;
/** Dishes per diet of one meal; an old row that only has the single `diet_dishes` text shows it as the "any diet" entry. */
const dietItems = (m: MenuMeal): MenuDietItem[] =>
  m.diet_items ?? (m.diet_dishes ? [{ diet_id: null, dishes: m.diet_dishes }] : []);

function MenuEditor({ day, onClose }: { day: MenuDay | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!day} onClose={onClose} title={day ? `${t('sanatorium.menu')} · ${fmtDate(day.date)}` : undefined} scroll>
      {day && <MenuForm key={day.date} day={day} onClose={onClose} />}
    </Sheet>
  );
}

// Mounted per opening; the draft starts from the day's saved dishes.
function MenuForm({ day, onClose }: { day: MenuDay; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const sp = useSpeech(day.date);
  const save = usePutMenu();
  const flight = useSingleFlight();
  const choices = useDietChoices(true);
  const [draft, setDraft] = useState<Draft>(() => {
    const d: Draft = {};
    for (const m of day.meals) d[m.meal] = { dishes: m.dishes ?? '', items: dietItems(m).map((x) => ({ ...x })) };
    return d;
  });
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    try {
      await save.mutateAsync(
        day.meals.map((m) => ({
          menu_date: day.date,
          meal: m.meal,
          dishes: draft[m.meal]!.dishes.trim(),
          diet_items: draft[m.meal]!.items.map((x) => ({ diet_id: x.diet_id, dishes: x.dishes.trim() })).filter((x) => x.dishes),
        })),
      );
      toast.success(t('sanatorium.menuSaved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View testID="menu-editor">
        {day.meals.map((x) => {
          const m = x.meal;
          const name = mealLabel(x, i18n.language, (k) => t(`sanatorium.meal.${k}`));
          return (
            <View key={m}>
              <MicInput speech={sp} field={`dishes-${m}`}
                label={name}
                value={draft[m]!.dishes}
                onChangeText={(v) => setDraft((d) => ({ ...d, [m]: { ...d[m]!, dishes: v } }))}
                multiline
                maxLength={2000}
                testID={`menu-${m}`}
              />
              <DietDishesEditor speech={sp}
                mealName={name}
                items={draft[m]!.items}
                choices={choices}
                onChange={(items) => setDraft((d) => ({ ...d, [m]: { ...d[m]!, items } }))}
                testID={`menu-diet-${m}`}
              />
            </View>
          );
        })}
        {!!error && <Text variant="label" tone="danger">{error}</Text>}
        <Button testID="menu-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { marginTop: 12 },
  stack: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  meal: { paddingVertical: 4, gap: 1 },
});
