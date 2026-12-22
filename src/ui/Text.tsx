// Text primitive: `variant` is a step of the type scale, `tone` a meaning. The face is the
// phone's own; the person's text size comes from `scaled`. The OS font scale is capped at 1.3.
import React from 'react';
import { StyleSheet, type TextProps, type TextStyle } from 'react-native';
import { Text as ScaledText } from './scaled';
import { useTheme } from '@/theme/ThemeProvider';
import type { FontWeight } from '@/theme/typography';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption' | 'number';
export type TextTone = 'fg' | 'muted' | 'subtle' | 'brand' | 'onBrand' | 'danger' | 'success' | 'link';

const TABULAR: TextStyle = { fontVariant: ['tabular-nums'] };
const VARIANTS: Record<TextVariant, TextStyle> = {
  display: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -0.9, ...TABULAR },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', letterSpacing: -0.5, ...TABULAR },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600', letterSpacing: -0.3, ...TABULAR },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400', letterSpacing: -0.3, ...TABULAR },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '500', letterSpacing: -0.15, ...TABULAR },
  caption: { fontSize: 13, lineHeight: 17, fontWeight: '400', ...TABULAR },
  number: { fontSize: 34, lineHeight: 39, fontWeight: '700', letterSpacing: -1.1, ...TABULAR },
};

export type UIText = TextProps & {
  /** See `scaled`: two lines instead of one when the text is large. */
  grow?: boolean;
  variant?: TextVariant;
  tone?: TextTone;
  weight?: FontWeight;
};

/** 800 and 900 are black in a system face; the look stops at bold. */
const cap = (w: TextStyle['fontWeight']): TextStyle['fontWeight'] => (Number(w) > 700 ? '700' : w);

export function Text({ variant = 'body', tone = 'fg', weight, style, ...rest }: UIText) {
  const { colors: c } = useTheme();
  const color = {
    fg: c.fg,
    muted: c.fgMuted,
    subtle: c.fgSubtle,
    brand: c.brandStrong,
    onBrand: c.fgOnBrand,
    danger: c.danger,
    success: c.success,
    link: c.drop,
  }[tone];
  const flat = StyleSheet.flatten(style) as TextStyle | undefined;
  return (
    <ScaledText
      maxFontSizeMultiplier={1.3}
      {...rest}
      style={[VARIANTS[variant], weight && { fontWeight: cap(weight) }, { color }, flat, flat?.fontWeight ? { fontWeight: cap(flat.fontWeight) } : null]}
    />
  );
}
