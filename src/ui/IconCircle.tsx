// Icon in a circle: solid green by default, a light spot (`soft`), or the colour of a meaning.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/ThemeProvider';
import { pill } from '@/theme/tokens';
import { Icon, type IconName } from '@/components/Icon';

export type CircleTone = 'solid' | 'soft' | 'warning' | 'danger';

export function IconCircle({ icon, tone = 'solid', size = 42 }: { icon: IconName; tone?: CircleTone; size?: number }) {
  const { colors: c } = useTheme();
  const skin = {
    solid: { box: { backgroundColor: c.brand }, fg: c.fgOnBrand },
    soft: { box: pill(c), fg: c.onPill },
    warning: { box: { backgroundColor: c.warningSoft }, fg: c.warning },
    danger: { box: { backgroundColor: c.dangerSoft }, fg: c.danger },
  }[tone];
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: size / 2 }, skin.box]}>
      <Icon name={icon} size={Math.round(size * 0.5)} color={skin.fg} />
    </View>
  );
}

const styles = StyleSheet.create({ box: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 } });
