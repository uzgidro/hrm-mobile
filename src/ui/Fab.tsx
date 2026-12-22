// The main action of a screen («new record»). Under a tab the floating bar draws it as a round
// button beside itself, so it never covers a list row; elsewhere it floats in the corner.
import React, { useContext, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme/ThemeProvider';
import { barGlass } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';
import { setFabSlot, TAB_BAR_HEIGHT, TabBarCovers, TabName } from './shellStore';

type Props = { onPress: () => void; accessibilityLabel: string; icon?: IconName; testID?: string };

export function Fab(props: Props) {
  const tab = useContext(TabName);
  const covers = useContext(TabBarCovers);
  return covers && tab ? <InBar tab={tab} {...props} /> : <Floating {...props} />;
}

function InBar({ tab, onPress, accessibilityLabel: label, icon = 'plus', testID }: Props & { tab: string }) {
  const latest = useRef(onPress);
  useEffect(() => {
    latest.current = onPress;
  });
  useEffect(() => {
    setFabSlot(tab, { onPress: () => latest.current(), label, icon, testID });
    return () => setFabSlot(tab, undefined);
  }, [tab, label, icon, testID]);
  return null;
}

function Floating({ onPress, accessibilityLabel, icon = 'plus', testID }: Props) {
  const insets = useSafeAreaInsets();
  return <RoundAction onPress={onPress} label={accessibilityLabel} icon={icon} testID={testID} style={[styles.corner, { bottom: 16 + insets.bottom }]} />;
}

export function RoundAction({
  onPress,
  label,
  icon,
  testID,
  style,
}: {
  onPress: () => void;
  label: string;
  icon: IconName;
  testID?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.round, barGlass(c), style, pressed && styles.pressed]}
    >
      <Icon name={icon} size={26} color={c.brandStrong} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { width: TAB_BAR_HEIGHT, height: TAB_BAR_HEIGHT, borderRadius: TAB_BAR_HEIGHT / 2, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', right: 20 },
  pressed: { transform: [{ scale: 0.94 }] },
});
