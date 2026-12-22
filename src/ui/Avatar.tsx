// Avatar: a photo, or initials on a light spot.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { useTheme } from '@/theme/ThemeProvider';
import { pill } from '@/theme/tokens';
import { useThumbFallback } from '@/lib/useThumbFallback';
import { Text } from './Text';

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return parts
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');
}

/** `thumb` — kichik nusxa (`photo_thumb_path`): bo'lsa shu yuklanadi, xatoda `uri` ga qaytadi. */
export function Avatar({ name, uri: full, thumb, size = 40 }: { name: string; uri?: string | null; thumb?: string | null; size?: number }) {
  const { colors: c } = useTheme();
  const { uri, key, onError } = useThumbFallback(thumb, full);
  const box = { width: size, height: size, borderRadius: size / 2 };
  if (uri) {
    return (
      <Image
        key={key}
        source={{ uri }}
        onError={onError}
        style={[box, { backgroundColor: c.surface2 }]}
        contentFit="cover"
        accessibilityLabel={name}
      />
    );
  }
  return (
    <View style={[box, styles.center, pill(c)]} accessibilityLabel={name}>
      <Text maxFontSizeMultiplier={1} style={{ color: c.onPill, fontSize: size * 0.36, lineHeight: size * 0.46, fontWeight: '600', letterSpacing: 0 }}>
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
