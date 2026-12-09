// Animated head-turn illustration for the face-login camera sheet. People did not understand the
// written "turn your head left" and failed the mandatory turn, so they now SEE the movement.
// One signed shared value `a` drives everything: -1 = head turned to the SCREEN left, 0 = facing
// the camera, +1 = turned to the SCREEN right. The camera preview is mirrored like a selfie, so
// the person's left is the screen left.
import { useEffect } from "react";
import { View } from "react-native";
import Svg, { Circle, Ellipse, G, Path } from "react-native-svg";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/theme/ThemeProvider";

export type HeadTurnMode = "front" | "left" | "right" | "demo";

type Props = {
  mode: HeadTurnMode;
  /** Spoken / read label of the current instruction. */
  label: string;
  /** The turn was detected: freeze the turned pose and show a check. Not driven yet. */
  reached?: boolean;
  /** Height in dp; the drawing is 1.4 times wider than tall. */
  size?: number;
};

const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const AnimatedG = Animated.createAnimatedComponent(G);

const SKIN = "#FFFFFF";
const HAIR = "#9FB1C7";
const INK = "#1F2937";
/** Horizontal drawing centre (viewBox is 140 x 100). */
const CX = 70;
const CY = 54;
/** Sideways travel of eyes/nose/mouth at a full turn, and how much they squash. */
const FEATURE_SHIFT = 10;
const FEATURE_SQUASH = 0.2;

const EASE = Easing.inOut(Easing.cubic);
const t = (to: number, ms: number) => withTiming(to, { duration: ms, easing: EASE });

/** One 2.4 s turn loop: hold forward, turn, hold turned, back. */
const turnLoop = (to: number) => withRepeat(withSequence(t(0, 600), t(to, 600), t(to, 600), t(0, 600)), -1);

/** ~6 s intro loop: front (ring), then left, then right, then a short rest. */
const demoLoop = () =>
  withRepeat(
    withSequence(
      t(0, 1600),
      t(-1, 600),
      t(-1, 500),
      t(0, 600),
      t(1, 600),
      t(1, 500),
      t(0, 600),
      t(0, 1000),
    ),
    -1,
  );

const clamp01 = (v: number) => {
  "worklet";
  return Math.min(1, Math.max(0, v));
};

export function HeadTurnGuide({ mode, label, reached = false, size = 100 }: Props) {
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();
  const dir = mode === "left" ? -1 : mode === "right" ? 1 : 0;
  const a = useSharedValue(reduceMotion || reached ? dir : 0);
  const ring = useSharedValue(0);

  useEffect(() => {
    const still = reduceMotion || reached;
    if (still) {
      a.value = dir;
      ring.value = 0;
      return;
    }
    if (mode === "demo") a.value = demoLoop();
    else if (dir !== 0) a.value = turnLoop(dir);
    else a.value = 0;
    if (mode === "front") {
      ring.value = withRepeat(withSequence(t(1, 900), t(0, 900)), -1);
    } else {
      ring.value = 0;
    }
  }, [mode, dir, reduceMotion, reached, a, ring]);

  const faceProps = useAnimatedProps(() => ({
    cx: CX + a.value * 3,
    rx: 27 - Math.abs(a.value) * 4,
  }));
  const featureProps = useAnimatedProps(() => {
    const s = 1 - Math.abs(a.value) * FEATURE_SQUASH;
    return { transform: [{ translateX: CX * (1 - s) + a.value * FEATURE_SHIFT }, { scaleX: s }] };
  });
  const hairProps = useAnimatedProps(() => {
    const s = 1 - Math.abs(a.value) * 0.08;
    return { transform: [{ translateX: CX * (1 - s) + a.value * 4 }, { scaleX: s }] };
  });
  // The ear on the side the head turns toward goes behind the cheek; the other one stays.
  const useEarProps = (side: -1 | 1) =>
    useAnimatedProps(() => {
      const hide = clamp01(a.value * side);
      const show = clamp01(-a.value * side);
      return { cx: CX + side * (29 - 3 * show) + a.value * 3, opacity: 1 - hide };
    });
  const leftEar = useEarProps(-1);
  const rightEar = useEarProps(1);
  const ringProps = useAnimatedProps(() => ({ r: 46 + ring.value * 4, opacity: 0.25 + ring.value * 0.5 }));
  // Arrows: only the one on the asked side (both in the demo), brightening with the turn.
  const useArrowProps = (side: -1 | 1) =>
    useAnimatedProps(() => {
      const along = clamp01(a.value * side);
      const active = mode === "demo" || dir === side;
      const base = mode === "demo" ? 0 : 0.4;
      const opacity = active ? (reduceMotion ? 0.9 : base + (1 - base) * along) : 0;
      return { opacity, transform: [{ translateX: along * 5 }] };
    });
  const leftArrow = useArrowProps(-1);
  const rightArrow = useArrowProps(1);

  const w = size * 1.4;
  const arrow = (
    <>
      <Path d="M108 28 Q126 54 108 80" stroke={colors.brand} strokeWidth={5} strokeLinecap="round" fill="none" />
      <Path
        d="M116 74 L107 81 L118 85"
        stroke={colors.brand}
        strokeWidth={5}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  );

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: w, height: size }}>
      <Svg width={w} height={size} viewBox="0 0 140 100">
        {(mode === "front" || mode === "demo") && (
          <AnimatedCircle
            cx={CX}
            cy={CY}
            fill="none"
            stroke={colors.brand}
            strokeWidth={3}
            animatedProps={ringProps}
          />
        )}
        <AnimatedEllipse cy={56} rx={6} ry={8} fill={SKIN} animatedProps={leftEar} />
        <AnimatedEllipse cy={56} rx={6} ry={8} fill={SKIN} animatedProps={rightEar} />
        <AnimatedEllipse cy={CY} ry={32} fill={SKIN} animatedProps={faceProps} />
        <AnimatedG animatedProps={hairProps}>
          <Path d="M43 46 C40 8 100 8 97 46 C90 33 80 29 70 29 C60 29 50 33 43 46 Z" fill={HAIR} />
        </AnimatedG>
        <AnimatedG animatedProps={featureProps}>
          <Ellipse cx={58} cy={52} rx={3.2} ry={4.2} fill={INK} />
          <Ellipse cx={82} cy={52} rx={3.2} ry={4.2} fill={INK} />
          <Path
            d="M70 55 L67 64 Q70 66 73 64"
            stroke={INK}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <Path d="M61 72 Q70 79 79 72" stroke={INK} strokeWidth={2.5} strokeLinecap="round" fill="none" />
        </AnimatedG>
        {/* Right-hand arrow as drawn; the left one is its mirror image. */}
        <G>
          <AnimatedG animatedProps={rightArrow}>{arrow}</AnimatedG>
        </G>
        <G transform="translate(140 0) scale(-1 1)">
          <AnimatedG animatedProps={leftArrow}>{arrow}</AnimatedG>
        </G>
        {reached && (
          <G>
            <Circle cx={CX + 24} cy={84} r={13} fill={colors.success} />
            <Path
              d="M64 84 L70 90 L80 78"
              transform="translate(24 0)"
              stroke="#FFFFFF"
              strokeWidth={4}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </G>
        )}
      </Svg>
    </View>
  );
}
