// Swipe right on an inner page goes back. iOS has it in the native stack (see the root
// layout); this one is for Android and the web. The page follows the finger over its own
// wallpaper and then leaves.
import React from 'react';
import { Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { swipeLock } from '@/ui/swipeLock';
import { touchScreen } from '../utils/touchScreen';
import { swipeBackAllowed, swipeTurn } from '../utils/swipe';

const goBack = () => {
  if (router.canGoBack()) router.back();
};

export function SwipeBack({ routeName, children }: { routeName: string; children: React.ReactNode }) {
  if (Platform.OS === 'ios' || !touchScreen() || !swipeBackAllowed(routeName)) return <>{children}</>;
  return <Swipeable>{children}</Swipeable>;
}

function Swipeable({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const still = useReducedMotion();
  const x = useSharedValue(0);
  const from = useSharedValue(0);
  const pan = Gesture.Pan()
    .activeOffsetX(24)
    .failOffsetX(-10)
    .failOffsetY([-14, 14])
    .maxPointers(1)
    .onTouchesMove((_e, manager) => {
      if (swipeLock.get()) manager.fail();
    })
    .onStart((e) => {
      from.set(e.translationX);
    })
    .onUpdate((e) => {
      if (!still) x.set(Math.max(0, e.translationX - from.get()));
    })
    .onEnd((e) => {
      const turn = swipeTurn(Math.max(0, e.translationX - from.get()), e.velocityX, width, true, false);
      if (!turn || still) {
        if (turn) runOnJS(goBack)();
        x.set(withTiming(0, { duration: 200 }));
        return;
      }
      x.set(
        withTiming(width, { duration: 180 }, (done) => {
          if (!done) return;
          runOnJS(goBack)();
          // The page comes back if it refused to close (a question about unsaved changes).
          x.set(withDelay(500, withTiming(0, { duration: 200 })));
        }),
      );
    });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <GestureDetector gesture={pan} touchAction="pan-y">
      <Animated.View style={[styles.fill, style]} collapsable={false}>
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
