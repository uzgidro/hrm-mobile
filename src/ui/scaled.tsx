// Text and TextInput that follow the person's text size. The whole app imports them from
// here instead of 'react-native' (lint enforces it): a screen written with RN's own Text
// would stay small while everything around it grows.
//
// They also hold the app to one scale: styles written for the previous look asked for
// 12, 14 or 16, and `typeSize` moves those to the nearest step (13, 15, 17). Sizes under
// 11.5 stay: they belong to dense grids whose cells have a fixed width.
import React, { createContext, useContext } from 'react';
import {
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { LARGE_SCALE, MAX_TOTAL_SCALE, useTextScale } from '@/store/textSizeStore';
import { useInputLog } from '@/services/actionLog/input';

/** So `useRef<TextInput>` keeps working. */
export type TextInput = RNTextInput;
export type Text = RNText;

/** RN's size when a style names none. */
const DEFAULT_SIZE = 14;
/** A Text inside a Text inherits its size; it must not get the default one. */
const Nested = createContext(false);

const round = (n: number) => Math.round(n * 100) / 100;

/** A size from an older style, moved to the type scale (13 small, 15 secondary, 17 body). */
export function typeSize(size: number): number {
  if (size < 11.5 || size >= 17) return size;
  if (size <= 13) return 13;
  return size <= 15 ? 15 : 17;
}

/** The style on the type scale; the line keeps its proportion. Untouched when nothing moves. */
export function onScale(style: TextStyle | undefined): TextStyle | undefined {
  const size = style?.fontSize;
  if (typeof size !== 'number') return style;
  const next = typeSize(size);
  if (next === size) return style;
  const line = style?.lineHeight;
  return { ...style, fontSize: next, ...(typeof line === 'number' && { lineHeight: Math.ceil((line * next) / size) }) };
}

/**
 * How much a size grows. Reading text (17 and under) takes the whole step; a heading is
 * already large and takes less of it, or its long words would no longer fit a phone.
 */
export function sizeScale(size: number, scale: number): number {
  if (size <= 17 || scale <= 1) return scale;
  const share = Math.max(0.35, 1 - (size - 17) / 20);
  return 1 + (scale - 1) * share;
}

/** The size part of a style at `scale`; `undefined` — nothing to change. */
export function scaledText(style: TextStyle | undefined, scale: number, fallback: number | undefined): TextStyle | undefined {
  const size = typeof style?.fontSize === 'number' ? style.fontSize : fallback;
  const line = style?.lineHeight;
  if (size === undefined && typeof line !== 'number') return undefined;
  const by = size === undefined ? scale : sizeScale(size, scale);
  return {
    ...(size !== undefined && { fontSize: round(size * by) }),
    ...(typeof line === 'number' && { lineHeight: round(line * by) }),
  };
}

/** The phone's setting multiplies ours: cap what it may add so both stay readable. */
export const osCap = (given: number | null | undefined, scale: number): number =>
  Math.max(1, Math.min(given || Infinity, MAX_TOTAL_SCALE / scale));

export type ScaledTextProps = TextProps & {
  ref?: React.Ref<RNText>;
  /** Names and titles go on to a second line (a third in large text) before they are cut. */
  grow?: boolean;
};

export function Text({ style, maxFontSizeMultiplier, grow, numberOfLines, ...rest }: ScaledTextProps) {
  const scale = useTextScale();
  const nested = useContext(Nested);
  const flat = onScale(StyleSheet.flatten(style) as TextStyle | undefined);
  if (scale === 1) {
    return (
      <Nested.Provider value>
        <RNText {...rest} numberOfLines={grow && numberOfLines ? Math.max(numberOfLines, 2) : numberOfLines} style={flat} maxFontSizeMultiplier={maxFontSizeMultiplier} />
      </Nested.Provider>
    );
  }
  return (
    <Nested.Provider value>
      <RNText
        {...rest}
        numberOfLines={grow && numberOfLines ? Math.max(numberOfLines, scale >= LARGE_SCALE ? 3 : 2) : numberOfLines}
        style={[flat, scaledText(flat, scale, nested ? undefined : DEFAULT_SIZE)]}
        maxFontSizeMultiplier={osCap(maxFontSizeMultiplier, scale)}
      />
    </Nested.Provider>
  );
}

/** Every field in the app is this one, so this is where INPUT is journalled. */
export function TextInput({
  style,
  maxFontSizeMultiplier,
  actionSecret,
  ...rest
}: TextInputProps & { ref?: React.Ref<RNTextInput>; actionSecret?: boolean }) {
  const scale = useTextScale();
  const log = useInputLog({ ...rest, actionSecret });
  const flat = onScale(StyleSheet.flatten(style) as TextStyle | undefined);
  if (scale === 1) return <RNTextInput {...rest} {...log} style={flat} maxFontSizeMultiplier={maxFontSizeMultiplier} />;
  return (
    <RNTextInput
      {...rest}
      {...log}
      style={[flat, scaledText(flat, scale, DEFAULT_SIZE)]}
      maxFontSizeMultiplier={osCap(maxFontSizeMultiplier, scale)}
    />
  );
}
