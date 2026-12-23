// The launch picture: ours, not the Expo template's, and it gives way to the moving one.
import fs from 'fs';
import path from 'path';
import { renderHook, act, screen } from '@testing-library/react-native';
import * as SplashScreen from 'expo-splash-screen';
import appJson from '../../../app.json';
import { useAuthBootstrap } from '../useAuthBootstrap';
import LaunchOverlay, { LAUNCH_TEXT_MS } from '@/components/LaunchOverlay';
import { useAuthStore } from '@/store/authStore';
import { useLangStore } from '@/store/langStore';
import { useOtaGateStore } from '@/store/otaGateStore';
import { renderWithProviders } from '@/test/renderWithProviders';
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
  gate.mockClear();
  useAuthStore.setState({ isLoading: true });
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

test('the still logo gives way before a slow update check, once', async () => {
  gate.mockReturnValue(new Promise(() => {}));
  await renderHook(() => useAuthBootstrap());
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect(gate).toHaveBeenCalledTimes(1);
  expect(hide).toHaveBeenCalledTimes(1);
  expect(useAuthStore.getState().isLoading).toBe(true); // LaunchOverlay still covers the app
});

test('a language read that hangs holds up neither the splash nor the update check', async () => {
  const hydrate = jest.spyOn(useLangStore.getState(), 'hydrate').mockReturnValue(new Promise(() => {}));
  gate.mockReturnValue(new Promise(() => {}));
  await renderHook(() => useAuthBootstrap());
  await act(async () => jest.advanceTimersByTimeAsync(600));
  expect(hide).toHaveBeenCalledTimes(1);
  expect(gate).toHaveBeenCalledTimes(1);
  hydrate.mockRestore();
});

test('the app opens once the account is known', async () => {
  gate.mockResolvedValue(undefined);
  await renderHook(() => useAuthBootstrap());
  await act(async () => jest.advanceTimersByTimeAsync(3000));
  expect(useAuthStore.getState().isLoading).toBe(false);
  expect(hide).toHaveBeenCalledTimes(1);
});

test('words appear only on a slow launch, at once for a download', async () => {
  await renderWithProviders(<LaunchOverlay />);
  expect(screen.queryByText('Yuklanmoqda…')).toBeNull();
  await act(async () => useOtaGateStore.getState().setPhase('downloading'));
  expect(screen.getByText('Yangilanish yuklanmoqda…')).toBeTruthy();
  await act(async () => useOtaGateStore.getState().setPhase('checking'));
  expect(screen.queryByText('Yangilanish tekshirilmoqda…')).toBeNull();
  await act(async () => jest.advanceTimersByTimeAsync(LAUNCH_TEXT_MS));
  expect(screen.getByText('Yangilanish tekshirilmoqda…')).toBeTruthy();
  await act(async () => useOtaGateStore.getState().setPhase('idle'));
  expect(screen.getByText('Yuklanmoqda…')).toBeTruthy();
});
