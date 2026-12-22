// The mint waves behind every screen. Drawn once per screen by the navigator (never by a
// list row) and never re-rendered while the theme and the window stay the same.
//
// It is sized to the WINDOW and shifted by the side rail, so the waves run on unbroken under
// the rail and the screen beside it.
import React, { createContext, useContext, useId } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { waves } from '@/theme/waves';

/** How far the screen starts from the left edge of the window: the width of the side rail. */
export const WallpaperOffset = createContext(0);

const D1 = 'M-20 330C70 250 150 300 230 380S360 470 420 400V560C330 640 250 560 170 490S40 430-20 500z';
const D2 = 'M-20 560C80 470 170 560 250 620S370 660 420 600V720C330 790 250 740 160 680S30 640-20 700z';
const D3 = 'M140-20C190 60 280 70 420 30V170C300 230 180 170 90-20z';
const D4 = 'M-20 760C90 690 200 780 420 730V864H-20z';

export const Wallpaper = React.memo(function Wallpaper() {
  const { isDark } = useTheme();
  const { width, height } = useWindowDimensions();
  const offset = useContext(WallpaperOffset);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const w = waves(isDark);
  return (
    <View
      testID="wallpaper"
      style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: w.ground }]}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg
        width={width}
        height={height}
        viewBox="0 0 390 844"
        preserveAspectRatio="xMidYMid slice"
        style={{ position: 'absolute', left: -offset, top: 0 }}
      >
        <Defs>
          {w.pairs.map(([from, to], i) => (
            <LinearGradient key={i} id={`${id}${i}`} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={from} />
              <Stop offset="1" stopColor={to} />
            </LinearGradient>
          ))}
        </Defs>
        <Rect width="390" height="844" fill={w.ground} />
        <Path d={D1} fill={`url(#${id}0)`} />
        <Path d={D2} fill={`url(#${id}1)`} />
        <Path d={D3} fill={`url(#${id}2)`} />
        <Path d={D4} fill={`url(#${id}0)`} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ clip: { overflow: 'hidden', pointerEvents: 'none' } });
