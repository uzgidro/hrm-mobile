import { useEffect, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Stack, router, type Href } from 'expo-router';
import { DefaultTheme, ThemeProvider as NavigationTheme } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';
import i18n from '../src/i18n';
import { useAuthStore } from '../src/store/authStore';
import { useLockStore } from '../src/store/lockStore';
import { createAppQueryClient } from '../src/lib/queryClient';
import { wireQueryFocusToAppState } from '../src/lib/queryFocus';
import { wireSessionCleanup } from '../src/lib/sessionCleanup';
import { wireBranchScope } from '../src/lib/branchScope';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
// Importing the service also installs the foreground notification handler (side effect).
import { addNotificationListeners } from '../src/services/notifications';
import { useAuthBootstrap } from '../src/auth/useAuthBootstrap';
import { useAppLock } from '../src/auth/useAppLock';
import { useTextSizeSync } from '../src/lib/textSizeSync';
import { checkAppUpdateOnLaunch } from '../src/services/appUpdates';
import { RootErrorBoundary } from '../src/components/RootErrorBoundary';
import { ToastHost } from '../src/components/ToastHost';
import { PageHeaderAccessory } from '../src/ui/PageHeader';
import { SanGuideHost } from '../src/features/sanatorium/guide/SanGuideHost';
import { LoginNameHost } from '../src/features/loginName/LoginNameHost';
import { BirthdayGreetingHost } from '../src/features/birthdays/components/BirthdayGreetingHost';
import { VisitOutbox } from '../src/features/sanatorium/components/VisitOutbox';
import { hasSanRole } from '../src/features/sanatorium/utils/sanatorium';
import { SanPageHelpButton } from '../src/features/sanatorium/guide/PageHelp';
import { ConfirmHost } from '../src/components/ConfirmHost';
import LaunchOverlay from '../src/components/LaunchOverlay';
import LockOverlay from '../src/features/security/components/LockOverlay';
import PasswordGateOverlay from '../src/features/security/components/PasswordGateOverlay';
import { useOtaGateStore } from '../src/store/otaGateStore';
import { AuthResolvedGate } from '../src/auth/AuthResolvedGate';
import { NavRail, useRailWidth } from '../src/components/NavRail';
import { Wallpaper, WallpaperOffset } from '../src/ui/Wallpaper';
import { Snowfall } from '../src/ui/winter/Snowfall';
import { useWinter } from '../src/lib/useWinter';
import { SwipeBack } from '../src/features/shell/components/SwipeBack';
import { swipeBackAllowed } from '../src/features/shell/utils/swipe';
import { ModuleGate } from '../src/components/ModuleGate';
import { useBreakpoint } from '../src/utils/responsive';
import { ActionCapture, useWebPressLog } from '../src/services/actionLog/ActionCapture';
import { installActionLog } from '../src/services/actionLog/install';
import { ScreenLog } from '../src/services/actionLog/useScreenLog';

const queryClient = createAppQueryClient();
// Before the first render: the first lists already need the branch.
wireBranchScope(queryClient);
// The action journal: every screen and press, from this one place.
installActionLog();

/** Navigators paint their own ground otherwise, and the wallpaper is under them. */
const NAV_THEME = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: 'transparent' } };

function ThemedNavigation() {
  const winter = useWinter();
  const { isDark } = useTheme();
  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isLoading = useAuthStore((s) => s.isLoading);
  const lockStatus = useLockStore((s) => s.status);
  const launching = useOtaGateStore((s) => s.phase !== 'idle') || isLoading;
  // Password rotation gate: the server says the password MUST be changed
  // (`/auth/me`, or a 403 `password_expired` caught by the api client).
  const passwordMustChange = useAuthStore((s) => !!s.user?.password_must_change);

  // Resolve the session at launch (seeds the store, drives the native splash).
  // Routing is declarative below via Stack.Protected on isAuthenticated.
  useAuthBootstrap();

  // Re-lock the app after it has spent RELOCK_AFTER_MS in the background.
  // The hook self-guards (web / non-'unlocked'), so it needs no conditions here.
  useAppLock();
  useTextSizeSync();
  useWebPressLog();

  // React Query's "focus" notion is wired to visibilitychange on the web and to
  // NOTHING in React Native — so every refetchInterval keeps hitting the network
  // while the app sits in the background. Wire it to AppState so polling pauses
  // when the app is backgrounded (battery + mobile data for field staff).
  useEffect(() => wireQueryFocusToAppState(), []);

  // Chiqish / boshqa foydalanuvchi kirishi: oldingi sessiyaning so'rov va rasm
  // keshi keyingi foydalanuvchiga ko'rinmasin (src/lib/sessionCleanup).
  useEffect(() => wireSessionCleanup(queryClient), [queryClient]);

  // The mandatory PIN gate. Native-only (SecureStore + the lock store report
  // 'unlocked' on web), rendered as a full-screen sibling of the navigator so
  // it never fights the Stack.Protected auth guards. Shown while a signed-in
  // user is still on 'setup-required' or 'locked'.
  const lockVisible =
    isAuthenticated && Platform.OS !== 'web' && lockStatus !== 'unlocked' && lockStatus !== 'unknown';

  // Google Play in-app update check — once, after startup settles and the lock
  // gate (if any) is cleared, so the native dialog never covers the splash or
  // the PIN pad. The service self-guards platform/Expo Go/no-update.
  const updateChecked = useRef(false);
  useEffect(() => {
    if (isLoading || updateChecked.current) return;
    if (lockVisible) return;
    updateChecked.current = true;
    void checkAppUpdateOnLaunch();
  }, [isLoading, lockVisible]);

  // The navigator mounts only once startup auth is resolved (AuthResolvedGate
  // below). A push tapped before that (cold start while the OTA gate / auth/me
  // runs) is parked and replayed once the navigator exists — router.push before
  // the root navigator mounts throws.
  const navReady = !isLoading;
  const pendingTapRoute = useRef<string | null>(null);

  // Refresh the in-app list / unread badge when a push lands in the foreground,
  // and navigate on tap. The listener helper lazy-loads the native module and
  // no-ops if it's unavailable (e.g. Expo Go), so this can't crash on mount.
  useEffect(() => {
    return addNotificationListeners({
      onForeground: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
      onTap: (route) => {
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        if (!route) return;
        if (!useAuthStore.getState().isLoading) setTimeout(() => router.push(route as Href), 400);
        else pendingTapRoute.current = route;
      },
    });
  }, [queryClient]);
  useEffect(() => {
    if (!navReady || !pendingTapRoute.current) return;
    const route = pendingTapRoute.current;
    pendingTapRoute.current = null;
    setTimeout(() => router.push(route as Href), 400);
  }, [navReady]);

  // Tablet / wide web: the NavRail sits beside EVERY signed-in screen (v2 shows
  // its sidebar on every page), not only inside (tabs) — pushed module screens
  // used to lose it. Phones keep the bottom TabBar inside (tabs) only.
  const { useRail } = useBreakpoint();
  // An invited doctor (`external-doctor`) is not an employee and the server refuses nearly every
  // route the shell calls (403 external_doctor_forbidden): no tabs, no NavRail — only the doctor's
  // desk screens (see the second Stack.Protected block below).
  const sanDoctor = useAuthStore((s) => hasSanRole(s.user, 'doctor'));
  const externalDoctor = useAuthStore((s) => s.user?.type === 'external-doctor');
  const showRail = useRail && isAuthenticated && navReady && !externalDoctor;
  const railWidth = useRailWidth();

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScreenLog />
      <PageHeaderAccessory.Provider value={SanPageHelpButton}>
      <View style={styles.row}>
        {/* Behind the rail and before the first screen; every screen has its own (screenLayout). */}
        <Wallpaper />
        {showRail && <NavRail />}
        <WallpaperOffset.Provider value={showRail ? railWidth : 0}>
        <View style={styles.fill}>
          {/* Deep links: the Stack must not mount before the session is known.
             With isAuthenticated still false on the first render, Stack.Protected
             drops the URL's screen (/zoom, /documents?seg=letters…) and, when the
             guard flips, the router lands on the (tabs) anchor — every web deep
             link ended on "/". Rendering a plain canvas until useAuthBootstrap
             settles keeps the initial URL state for the navigator's first mount.
             LaunchOverlay covers it meanwhile; the PIN overlay below does not depend on it. */}
          <AuthResolvedGate fallback={<View testID="boot-canvas" style={styles.fill} />}>
            <NavigationTheme value={NAV_THEME}>
            <Stack
              screenOptions={({ route }) => ({
                headerShown: false,
                contentStyle: styles.clear,
                // iOS: the swipe back starts anywhere, not only at the edge. Android and web: SwipeBack.
                fullScreenGestureEnabled: swipeBackAllowed(route.name),
              })}
              // Modulning o'z sahifasi kirish huquqisiz to'g'ridan-to'g'ri havola bilan
              // ochilsa — admin ramkasi o'rniga «Ruxsat yo'q» (src/components/ModuleGate).
              // Each screen brings its own wallpaper: with one behind the whole stack the page being
              // left would show through the one that slides in.
              screenLayout={({ route, children }) => (
                <View style={styles.fill}>
                  <Wallpaper />
                  {winter && <Snowfall />}
                  <SwipeBack routeName={route.name}>
                    <ModuleGate routeName={route.name}>{children}</ModuleGate>
                  </SwipeBack>
                </View>
              )}
            >
              {/* Declarative auth gate: the guards redirect automatically when
                  isAuthenticated flips (login/logout), replacing the old imperative
                  router.replace calls in AuthLoader. */}
              <Stack.Protected guard={!isAuthenticated}>
                <Stack.Screen name="(auth)" />
              </Stack.Protected>

              <Stack.Protected guard={isAuthenticated && !externalDoctor}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="profile-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="profile-edit" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="team" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="attendance-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="employee-calendar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="work-leaves" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="create-leave" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="team-leaves" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="employees-list" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="phone-directory" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="home-customise" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="birthdays" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="salary" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="leave-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="order-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="create-order" options={{ animation: 'slide_from_bottom' }} />
                {/* QR orqali web'ga kirishni tasdiqlash (kamera) — faqat kirgan foydalanuvchi. */}
                <Stack.Screen name="qr-scan" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="order-document" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="create-letter" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="letter-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="letter-document" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="submit-report" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="news" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="media" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="jonli-tashrif" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="mehmon-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="mehmon-form" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="texnik-yordam" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="texnik-yordam-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="texnik-yordam-form" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="terminallar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="chairman-tasks" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="chairman-task-form" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="loyihalar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="loyiha-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="loyiha-card-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="hujjatlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="hujjat-viewer" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="kpi" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kpi-entry" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kpi-team" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kpi-corporate" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kpi-dashboard" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tabel" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="navbatchilik" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="navbatchilik-grid" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="bayramlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kpp" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="monitoring-panel" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="vaqtinchalik-buyruqlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="buyruq-turlari" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="ijro" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="topshiriqlar-xronologiyasi" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="topshiriq" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="topshiriq-form" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="topshiriq-fayl" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="registratsiya-holati" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="masullar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kadr-nazorati" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tuzilma" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="shtat" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="video-qollanma" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="interaktiv-xizmatlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="ish-rejasi" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="malaka-oshirish" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="oquv-markazi" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kurs-detail" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kurs-player" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kurs-tahrir" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="kurs-dars" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="auditlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="keldim" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="mobil-belgilar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sogliq-korigi" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="dam-olish-tabeli" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-stays" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-doctor" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-scan" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-card-scan" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-my-lists" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-conclusions" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-guest" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-appointment" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-care-path" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-nurse" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-kitchen" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-requests" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-guests" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-stay" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-bookings" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-rooms" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-settings" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-menu" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-journey" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-location" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-territory" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-info" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-broadcasts" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-waitlist" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-housekeeping" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-transfers" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-arrive" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-all" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-setup" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-my-guests" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sanatorium-overview" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="zoom" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tibbiy-korik" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tibbiy-sorovlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-reception" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-head" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-head-visit" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-exam" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-exam-qr" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-exam-scan" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="medical-exam-results" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="hisobotlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="hisobot" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="avtopark" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="avtomobil" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tizim-holati" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="lms" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="audit-log" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="foydalanuvchilar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="nomzodlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="nomzod" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="filiallar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="turniketlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="qoshimcha-maydonlar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="malumotnomalar" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="tabel-sozlamalari" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="assistant" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="loyiha-form" options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="change-pin" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="push-diagnostics" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="mashina-sorovlari" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="sessiyalar" options={{ animation: 'slide_from_right' }} />
              </Stack.Protected>

              {/* Doctor's desk (staff doctors AND invited doctors). Declared AFTER the shell block:
                  staff users keep (tabs) as their first screen, while an invited doctor — whose
                  shell block is switched off above — lands on `doctor-desk`, the first screen here. */}
              <Stack.Protected guard={isAuthenticated}>
                <Stack.Screen name="doctor-desk" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="doctor-scan" options={{ animation: 'slide_from_right' }} />
                <Stack.Screen name="doctor-patient" options={{ animation: 'slide_from_right' }} />
              </Stack.Protected>
            </Stack>
            </NavigationTheme>
          </AuthResolvedGate>
        </View>
        </WallpaperOffset.Provider>
      </View>
      </PageHeaderAccessory.Provider>
      {/* Sanatorium introduction: the offer and the walk (draws nothing for anyone without a sanatorium role). */}
      {isAuthenticated && <SanGuideHost />}
      {/* Reminder to add a username (draws nothing once there is one). */}
      {isAuthenticated && <LoginNameHost locked={lockVisible || launching} />}
      {/* The person's own birthday greeting (draws nothing on any other day). */}
      {isAuthenticated && !externalDoctor && <BirthdayGreetingHost locked={lockVisible || launching} />}
      {/* Visits that a sanatorium doctor finished without a connection (draws nothing). */}
      {isAuthenticated && sanDoctor && <VisitOutbox />}
      <ToastHost />
      {/* Global confirm dialogs (logout, delete, reject, update) rendered once
          here so imperative confirm() works from hooks and services too. */}
      <ConfirmHost />
      {/* Password rotation: below the PIN gate (unlock first), above the app. */}
      {isAuthenticated && passwordMustChange && <PasswordGateOverlay />}
      {/* Above everything (incl. toasts): the PIN gate covers the whole app. */}
      {lockVisible && <LockOverlay />}
      {/* Above the PIN gate too: the native splash leaves as soon as this can be seen, so
          it covers everything until the session is known and no update is pending. */}
      {launching && <LaunchOverlay />}
    </>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={styles.fill}>
      <SafeAreaProvider>
        <I18nextProvider i18n={i18n}>
          <ThemeProvider>
            <RootErrorBoundary>
              <QueryClientProvider client={queryClient}>
                <ActionCapture>
                  <ThemedNavigation />
                </ActionCapture>
              </QueryClientProvider>
            </RootErrorBoundary>
          </ThemeProvider>
        </I18nextProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flex: 1, flexDirection: 'row' },
  clear: { backgroundColor: 'transparent' },
});
