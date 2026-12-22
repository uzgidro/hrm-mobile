import { Platform } from 'react-native';

/** A mouse drag selects text: in a browser the swipes are only for touch screens. */
export const touchScreen = (): boolean =>
  Platform.OS !== 'web' || (typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
