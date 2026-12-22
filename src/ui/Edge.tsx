// The page fades out under the status bar and behind the floating bars, so text never runs
// into them. A plain gradient: it costs nothing on a slow phone and needs no blur.
import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme/ThemeProvider';

export function Edge({ side, height }: { side: 'top' | 'bottom'; height: number }) {
  const { colors: c } = useTheme();
  const solid = `${c.edge}E6`;
  const clear = `${c.edge}00`;
  return (
    <LinearGradient
      colors={side === 'top' ? [solid, solid, clear] : [clear, solid, c.edge]}
      locations={side === 'top' ? [0, 0.55, 1] : [0, 0.42, 0.8]}
      style={[styles.edge, side === 'top' ? styles.top : styles.bottom, { height }]}
    />
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', left: 0, right: 0, pointerEvents: 'none' },
  top: { top: 0 },
  bottom: { bottom: 0 },
});
