// Blur under floating glass (tab bar, header buttons, sheets). Decoration only: whatever lies
// on it must read without it, because Android draws none and a build made before 2.2.0 has no
// native view. Never use it in a list row.
import React from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { useTheme } from '@/theme/ThemeProvider';

type NativeBlur = React.ComponentType<{ tint: 'light' | 'dark'; intensity: number; style?: StyleProp<ViewStyle> }>;

let cached: NativeBlur | null | undefined;
/** `null` where the view does not exist. Importing expo-blur without its module would crash. */
function nativeBlur(): NativeBlur | null {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS === 'ios' && requireOptionalNativeModule('ExpoBlur')) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = (require('expo-blur') as { BlurView: NativeBlur }).BlurView;
  }
  return cached;
}

const WEB = { backdropFilter: 'blur(16px) saturate(190%)', WebkitBackdropFilter: 'blur(16px) saturate(190%)' } as unknown as ViewStyle;

/** Fills its parent; put it first and give the parent the glass style. */
export function Blur({ radius, intensity = 40 }: { radius: number; intensity?: number }) {
  const { isDark } = useTheme();
  const box = [StyleSheet.absoluteFill, styles.box, { borderRadius: radius }];
  if (Platform.OS === 'web') return <View style={[box, WEB]} />;
  const Native = nativeBlur();
  return Native ? <Native tint={isDark ? 'dark' : 'light'} intensity={intensity} style={box} /> : null;
}

const styles = StyleSheet.create({ box: { overflow: 'hidden', pointerEvents: 'none' } });
