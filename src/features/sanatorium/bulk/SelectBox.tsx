// Check box drawn at the left of a row while the list is in selection mode.
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Icon } from '@/components/Icon';
import { useTheme } from '@/theme/ThemeProvider';

export function SelectBox({ on, onPress, testID }: { on: boolean; onPress: () => void; testID?: string }) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      hitSlop={8}
      testID={testID}
      style={[styles.box, { borderColor: on ? c.brand : c.border, backgroundColor: on ? c.brand : c.surface }]}
    >
      {on && <Icon name="check" size={14} color={c.fgOnBrand} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({ box: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' } });

/** The check box of a card header: drawn only while the list is in selection mode. */
export function RowBox({ sel, id, testID }: { sel: { on: boolean; has: (id: number) => boolean; toggle: (id: number) => void }; id: number; testID: string }) {
  if (!sel.on) return null;
  return <SelectBox on={sel.has(id)} onPress={() => sel.toggle(id)} testID={testID} />;
}
