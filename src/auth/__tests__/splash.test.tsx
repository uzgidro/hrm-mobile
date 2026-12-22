// The launch picture: ours, not the Expo template's, and it never hides a slow update check.
import fs from 'fs';
import path from 'path';
import { renderHook, act } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import appJson from '../../../app.json';
import { SPLASH_MAX_MS, useAuthBootstrap } from '../useAuthBootstrap';
import { applyPendingUpdateOnLaunch } from '@/services/otaUpdates';

jest.mock('expo-splash-screen', () => ({
  preventAutoHideAsync: jest.fn(() => Promise.resolve()),
  hideAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('@/services/otaUpdates', () => ({ applyPendingUpdateOnLaunch: jest.fn() }));
jest.mock('../bootstrap', () => ({
  readCachedUser: jest.fn(async () => null),
  resolveBootstrap: jest.fn(async () => ({ status: 'unauthenticated' })),
}));
jest.mock('../push', () => ({ setupPushNotifications: jest.fn() }));

const hide = SplashScreen.hideAsync as jest.Mock;
const gate = applyPendingUpdateOnLaunch as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  hide.mockClear();
});
afterEach(() => jest.useRealTimers());

test('app.json names our own image; without it the build ships the Expo template logo', () => {
  const entry = appJson.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as
    | [string, { image: string; backgroundColor: string; dark: { backgroundColor: string } }]
    | undefined;
  expect(entry?.[1].image).toBeTruthy();
  expect(fs.existsSync(path.join(__dirname, '../../..', entry![1].image))).toBe(true);
  expect(entry![1].dark.backgroundColor).toBeTruthy();
});

test('a slow update check: the logo leaves after SPLASH_MAX_MS so the message is seen', async () => {
  gate.mockReturnValue(new Promise(() => {}));
  await renderHook(() => useAuthBootstrap());
  await act(async () => jest.advanceTimersByTime(SPLASH_MAX_MS - 1));
  expect(hide).not.toHaveBeenCalled();
  await act(async () => jest.advanceTimersByTime(1));
  expect(hide).toHaveBeenCalledTimes(1);
});

test('a quick check: the logo stays until the account is known, and hides once', async () => {
  gate.mockResolvedValue(undefined);
  await renderHook(() => useAuthBootstrap());
  await act(async () => jest.advanceTimersByTimeAsync(SPLASH_MAX_MS * 2));
  expect(hide).toHaveBeenCalledTimes(1);
});
