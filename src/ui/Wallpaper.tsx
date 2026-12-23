// The plain ground behind every screen, with a snowy wood along the bottom in season. The waves it
// had were taken out at the user's request (2026-12-23): they made the text harder to read.
//
// It is sized to the WINDOW and shifted by the side rail, so the wood runs on unbroken under the
// rail and the screen beside it.
import React, { createContext, useContext } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';
import { useWinter } from '@/lib/useWinter';
import { FIR, FIR_SNOW } from './winter/trees';

/** How far the screen starts from the left edge of the window: the width of the side rail. */
export const WallpaperOffset = createContext(0);

/** The strip along the bottom, repeated across wide windows so the firs stay small everywhere. */
const TILE = 390;
const TALL = 124;
// One tile of the hills; the ends meet in height and slope, so the repeats join without a kink.
const BACK = [[65, 42, 130, 52, 195, 68], [260, 84, 325, 90, 390, 66]] as const;
const FRONT = [[70, 70, 130, 92, 195, 92], [260, 92, 320, 102, 390, 86]] as const;

function hills(tile: readonly (readonly number[])[], tiles: number): string {
  let d = `M0 ${tile[tile.length - 1]![5]}`;
  for (let i = 0; i < tiles; i += 1) for (const p of tile) d += `C${p.map((v, k) => (k % 2 ? v : v + i * TILE)).join(' ')}`;
  return `${d}V${TALL}H0z`;
}

/** The wood on the far hill: x, foot, scale. */
const WOOD = [[22, 74, 0.62], [52, 72, 0.44], [150, 76, 0.5], [262, 86, 0.46], [292, 86, 0.7], [362, 78, 0.56]] as const;

export const Wallpaper = React.memo(function Wallpaper() {
  const { colors: c } = useTheme();
  const winter = useWinter();
  return (
    <View
      testID="wallpaper"
      style={[StyleSheet.absoluteFill, styles.clip, { backgroundColor: c.bg }]}
      aria-hidden
      importantForAccessibility="no-hide-descendants"
    >
      {winter && <SnowyWood />}
    </View>
  );
});

function SnowyWood() {
  const { isDark } = useTheme();
  const { width } = useWindowDimensions();
  const offset = useContext(WallpaperOffset);
  const ink = winterInk(isDark);
  const tiles = Math.ceil(width / TILE);
  return (
    <Svg width={width} height={TALL} style={{ position: 'absolute', left: -offset, bottom: 0 }}>
      <Path d={hills(BACK, tiles)} fill={ink.snow} opacity={isDark ? 0.07 : 0.6} />
      {Array.from({ length: tiles }, (_, i) =>
        WOOD.map(([x, y, s]) => (
          <G key={`${i}-${x}`} x={x + i * TILE} y={y} scale={s}>
            <Path d={FIR} fill={ink.wood} />
            <Path d={FIR_SNOW} fill={ink.woodSnow} />
          </G>
        )),
      )}
      <Path d={hills(FRONT, tiles)} fill={ink.snow} opacity={isDark ? 0.14 : 0.95} />
    </Svg>
  );
}

const styles = StyleSheet.create({ clip: { overflow: 'hidden', pointerEvents: 'none' } });
