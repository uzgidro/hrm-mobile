// Menu editor: dishes per diet for one meal (diet = null means "guests on any diet"), plus chips to add a row.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { MicInput, type Speech } from '@/features/sanatorium/spoken/MicField';
import { Chip, IconButton, Text } from '@/ui';
import { dietsQuery } from '../api/sections2';
import { useQuery } from '@tanstack/react-query';
import type { MenuDietItem } from '../types';
import { pickText } from '../utils/sections2';
import { useSanFeatures } from '../utils/features';

/** Diet id -> option list for the menu: "any diet" first, then the active catalog diets (diet section on). */
export function useDietChoices(enabled: boolean): { id: number | null; label: string }[] {
  const { t, i18n } = useTranslation();
  const dietOn = useSanFeatures().on('diet');
  const q = useQuery(dietsQuery(false, enabled && dietOn));
  return [
    { id: null, label: t('sanatorium.anyDiet') },
    ...(q.data ?? []).map((d) => ({ id: d.id, label: pickText(d as unknown as Record<string, unknown>, 'name', i18n.language) || d.code })),
  ];
}

export function DietDishesEditor({
  mealName, items, onChange, choices, readOnly, testID, speech,
}: {
  mealName: string;
  items: MenuDietItem[];
  onChange: (next: MenuDietItem[]) => void;
  choices: { id: number | null; label: string }[];
  readOnly?: boolean;
  testID: string;
  speech?: Speech;
}) {
  const { t } = useTranslation();
  const label = (id: number | null) => choices.find((c) => c.id === id)?.label ?? String(id);
  const free = choices.filter((c) => !items.some((x) => x.diet_id === c.id));
  return (
    <View>
      {items.map((it, i) => (
        <View key={String(it.diet_id)} style={styles.row}>
          <View style={styles.flex}>
            <MicInput
              speech={readOnly ? undefined : speech}
              field={`${testID}-${it.diet_id ?? 'any'}`}
              label={`${mealName} · ${label(it.diet_id)}`}
              value={it.dishes}
              onChangeText={(v) => (readOnly ? undefined : onChange(items.map((x, j) => (j === i ? { ...x, dishes: v } : x))))}
              multiline
              maxLength={2000}
              testID={`${testID}-${it.diet_id ?? 'any'}`}
            />
          </View>
          {!readOnly && (
            <IconButton icon="trash" tone="soft" accessibilityLabel={t('sanatorium.removeDietDishes')} onPress={() => onChange(items.filter((_, j) => j !== i))} testID={`${testID}-${it.diet_id ?? 'any'}-del`} />
          )}
        </View>
      ))}
      {!readOnly && free.length > 0 && (
        <View>
          <Text variant="caption" tone="muted">{t('sanatorium.addDietDishes')}</Text>
          <View style={styles.chips}>
            {free.map((c) => (
              <Chip key={String(c.id)} label={c.label} selected={false} onPress={() => onChange([...items, { diet_id: c.id, dishes: '' }])} testID={`${testID}-add-${c.id ?? 'any'}`} />
            ))}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4, marginBottom: 6 },
});
