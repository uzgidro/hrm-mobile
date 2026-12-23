// The mint waves behind every screen. Drawn once per screen by the navigator (never by a
// list row) and never re-rendered while the theme and the window stay the same.
//
// It is sized to the WINDOW and shifted by the side rail, so the waves run on unbroken under
// the rail and the screen beside it.
import React, { createContext, useContext, useId } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop, G } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { waves } from '@/theme/waves';
import { winterInk, winterWaves } from '@/theme/winter';
import { FIR, FIR_SNOW } from './winter/trees';
import { useWinter } from '@/lib/useWinter';

/** How far the screen starts from the left edge of the window: the width of the side rail. */
export const WallpaperOffset = createContext(0);

const D1 = 'M-20 330C70 250 150 300 230 380S360 470 420 400V560C330 640 250 560 170 490S40 430-20 500z';
const D2 = 'M-20 560C80 470 170 560 250 620S370 660 420 600V720C330 790 250 740 160 680S30 640-20 700z';
const D3 = 'M140-20C190 60 280 70 420 30V170C300 230 180 170 90-20z';
// Snow lying along the bottom, in season.
const SNOW_BACK = 'M-20 792C50 762 120 770 190 788S330 808 420 768V864H-20z';
/** The wood on the far hill: x, foot, scale. */
const WOOD = [[22, 794, 0.62], [52, 792, 0.44], [150, 796, 0.5], [262, 806, 0.46], [292, 806, 0.7], [362, 798, 0.56]] as const;
const SNOW_FRONT = 'M-20 812C70 790 150 822 230 812S360 786 420 806V864H-20z';
const D4 = 'M-20 760C90 690 200 780 420 730V864H-20z';

export const Wallpaper = React.memo(function Wallpaper() {
  const { isDark } = useTheme();
  const { width, height } = useWindowDimensions();
  const offset = useContext(WallpaperOffset);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const winter = useWinter();
  const w = winter ? winterWaves(isDark) : waves(isDark);
  const ink = winterInk(isDark);
  const snow = ink.snow;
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
        {winter && (
          <>
            <Path d={SNOW_BACK} fill={snow} opacity={isDark ? 0.07 : 0.6} />
            {WOOD.map(([x, y, s]) => (
              <G key={x} x={x} y={y} scale={s}>
                <Path d={FIR} fill={ink.wood} />
                <Path d={FIR_SNOW} fill={ink.woodSnow} />
              </G>
            ))}
            <Path d={SNOW_FRONT} fill={snow} opacity={isDark ? 0.14 : 0.95} />
          </>
        )}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ clip: { overflow: 'hidden', pointerEvents: 'none' } });
