// A string of coloured lights along the top of the sign-in page, in season.
import React from 'react';
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useTheme } from '@/theme/ThemeProvider';
import { winterInk } from '@/theme/winter';
import { BULB, BULBS, SWAG } from './trees';

const SCALE = 0.8;
export const GARLAND_HEIGHT = 34 * SCALE;

export function Garland() {
  const { isDark } = useTheme();
  const { width } = useWindowDimensions();
  const c = winterInk(isDark);
  const swags = Math.ceil(width / (SWAG * SCALE));
  return (
    <Svg width={width} height={GARLAND_HEIGHT} viewBox={`0 0 ${width / SCALE} 34`}>
      {Array.from({ length: swags }, (_, s) => (
        <G key={s} x={s * SWAG}>
          <Path d={`M0 0Q${SWAG / 2} 29 ${SWAG} 0`} fill="none" stroke={c.fir} strokeWidth={1.6} />
          {BULBS.map(([x, y, tilt], i) => (
            <G key={x} x={x} y={y} rotation={tilt}>
              <Circle cy={7.5} r={8.5} fill={c.lights[i]} opacity={0.2} />
              <Rect x={-1.8} y={-0.8} width={3.6} height={3.4} rx={0.8} fill={c.firDeep} />
              <Path d={BULB} fill={c.lights[i]} />
              <Ellipse cx={-1.2} cy={5.6} rx={0.8} ry={1.7} fill={c.shine} opacity={0.65} />
            </G>
          ))}
        </G>
      ))}
    </Svg>
  );
}
