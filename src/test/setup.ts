// Jest setup — runs before every test file (setupFilesAfterEnv).
// RNTL auto-registers its matchers and cleanup on import. Data-layer tests mock
// the axios adapter with axios-mock-adapter (the app talks to the backend
// exclusively through the axios `apiClient`), so no network server is needed.

import '@testing-library/react-native';

// expo-image → a plain View that forwards props, so avatar tests can render
// without the native image layer.
jest.mock('expo-image', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    Image: (props: Record<string, unknown>) =>
      React.createElement(View, { ...props, testID: props.testID ?? 'expo-image' }),
  };
});

// react-native-webview → a plain View. WebView'ning native moduli jest'da yo'q
// (`TurboModuleRegistry.getEnforcing('RNCWebView')` yiqiladi), lekin uni
// ishlatadigan ekranlarni (hujjat ko'ruvchi, turniket hodisasi xaritasi) shunda
// ham render qilib tekshirish mumkin.
jest.mock('react-native-webview', () => {
  const React = require('react');
  const { View } = require('react-native');
  const WebView = (props: Record<string, unknown>) =>
    React.createElement(View, { ...props, testID: props.testID ?? 'webview' });
  return { __esModule: true, WebView, default: WebView };
});

// expo-secure-store → in-memory map so storage.ts works without the native layer.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => (store.has(k) ? store.get(k)! : null)),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});

// expo-crypto → node:crypto, so PIN hashing is real (deterministic) in tests.
jest.mock('expo-crypto', () => {
  const { createHash } = require('crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: jest.fn(async (_alg: string, data: string) =>
      createHash('sha256').update(data, 'utf8').digest('hex')
    ),
    randomUUID: jest.fn(() => require('crypto').randomUUID()),
    getRandomBytesAsync: jest.fn(async (n: number) =>
      Uint8Array.from({ length: n }, (_, i) => (i * 31 + 7) % 256)
    ),
  };
});

// expo-local-authentication → configurable stub; tests flip the mocks per case.
// Maxfiy ekranlarda skrinshot taqiqi (src/lib/screenPrivacy) — native modul jest'da yo'q.
jest.mock('expo-screen-capture', () => ({
  preventScreenCaptureAsync: jest.fn(async () => {}),
  allowScreenCaptureAsync: jest.fn(async () => {}),
}));

jest.mock('expo-local-authentication', () => ({
  hasHardwareAsync: jest.fn(async () => false),
  isEnrolledAsync: jest.fn(async () => false),
  authenticateAsync: jest.fn(async () => ({ success: false })),
}));

// expo-localization → deterministic device locale (Uzbek Latin) so language
// detection is stable in tests; individual tests can override getLocales.
jest.mock('expo-localization', () => ({
  getLocales: jest.fn(() => [{ languageTag: 'uz-UZ', languageCode: 'uz', textDirection: 'ltr' }]),
}));

// react-native-reanimated (Tomchi maskoti) — worklets native moduli jest'da
// yo'q, shuning uchun kutubxonalarning o'z rasmiy mock'lari ishlatiladi.
jest.mock('react-native-worklets', () => require('react-native-worklets/src/mock'));
// Mock'da `useReducedMotion` yo'q; `true` qaytarsak Tomchi takrorlanuvchi
// animatsiya/taymerlarni umuman ishga tushirmaydi — testlar deterministik.
jest.mock('react-native-reanimated', () => ({
  ...require('react-native-reanimated/mock'),
  useReducedMotion: () => true,
}));

// react-native-gesture-handler — the library's own mock of its native module.
require('react-native-gesture-handler/jestSetup');

// react-native-sortables measures and places rows on the UI thread, which jest has not.
// The stand-in draws the rows in order; a test ends a drag with
// `fireEvent(getByTestId('sortable-grid'), 'dragEnd', { fromIndex, toIndex })`.
jest.mock('react-native-sortables', () => {
  const React = require('react');
  const { View } = require('react-native');
  // `any`: a jest.mock factory may not refer to named types.
  const Grid = ({ data, keyExtractor, renderItem, onDragEnd, sortEnabled = true }: any) =>
    React.createElement(
      View,
      { testID: 'sortable-grid', onDragEnd, accessibilityState: { disabled: !sortEnabled } },
      data.map((item: any, index: number) => React.createElement(React.Fragment, { key: keyExtractor(item, index) }, renderItem({ item, index }))),
    );
  const Handle = ({ children }: any) => children;
  // No row is ever held here.
  const useItemContext = () => ({ activationAnimationProgress: { value: 0 } });
  return { __esModule: true, default: { Grid, Handle }, useItemContext };
});
