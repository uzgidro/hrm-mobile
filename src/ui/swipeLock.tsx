// The sideways swipe of the shell (next tab, back) and content that is itself moved sideways.
// A native horizontal list wins by itself: it takes the touch first. A map, a WebView, a
// slider or a drag handle does not, so it stands inside <SwipeGuard>.
import React from 'react';
import { View, type ViewProps } from 'react-native';
import { makeMutable } from 'react-native-reanimated';

export const swipeLock = makeMutable(false);
const lock = () => {
  swipeLock.set(true);
};
const release = () => {
  swipeLock.set(false);
};

export function SwipeGuard(props: ViewProps) {
  return <View {...props} onTouchStart={lock} onTouchEnd={release} onTouchCancel={release} />;
}
