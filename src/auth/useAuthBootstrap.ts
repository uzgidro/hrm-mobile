// Drives startup auth resolution and the native splash screen, feeding the
// authStore. Routing itself is declarative (Stack.Protected on isAuthenticated
// in the root layout) — this hook only decides WHO the user is, not WHERE to go.
//
// Non-blocking startup: if a cached user exists we seed the store and hide the
// splash immediately, then let resolveBootstrap refresh auth/me in the
// background. With no cache we wait for resolveBootstrap before hiding the
// splash (there's nothing to show yet).
//
// NOTE: app.json has no `splash` key, so there is no native splash image/
// background configured for preventAutoHideAsync to actually hold — it only
// suppresses Expo's default blank screen a little longer, it can't show
// progress. That's why the OTA gate below is covered by an in-app
// UpdatingOverlay (see src/components/UpdatingOverlay.tsx + otaGateStore)
// instead of relying on the native splash.
import { useEffect } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { useAuthStore } from '../store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { usePrefsStore } from '../store/prefsStore';
import { useLockStore } from '../store/lockStore';
import { useLangStore } from '../store/langStore';
import { useTextSizeStore } from '../store/textSizeStore';
import { resolveBootstrap, readCachedUser } from './bootstrap';
import { setupPushNotifications } from './push';
import { applyPendingUpdateOnLaunch } from '../services/otaUpdates';
import { adoptLegacyDraftsForRestoredSession, cancelLegacyDraftAdoption } from '../lib/formDraft';
import { QUEUE_KEY } from '../features/checkin/lib/queue';

// Keep the (default, unconfigured) splash up until we've decided the initial
// auth state. Errors (already hidden, etc.) are non-fatal.
SplashScreen.preventAutoHideAsync().catch(() => {});

export function useAuthBootstrap() {
  const setUser = useAuthStore((s) => s.setUser);
  const setLoading = useAuthStore((s) => s.setLoading);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    let done = false;
    const hideSplash = () => {
      if (done) return;
      done = true;
      SplashScreen.hideAsync().catch(() => {});
    };

    (async () => {
      // Synchronous OTA gate: pull+apply any pending EAS Update before we do
      // anything else. There is no `splash` key in app.json — preventAutoHideAsync
      // below has nothing native to hold — so UpdatingOverlay (rendered in
      // _layout, driven by otaGateStore) is what actually covers the screen
      // while this runs. On a production build with a pending update this never
      // resolves — it reloadAsync()es into the new bundle. Otherwise it's a
      // fast no-op (dev/web) or falls through in ≤10s (slow network), and
      // bootstrap continues exactly as before.
      await applyPendingUpdateOnLaunch();

      usePrefsStore.getState().hydrate();
      // Saqlangan faol filial BIRINCHI ekrandan oldin — aks holda global hisob avval butun
      // tashkilotni so'rab, keyin filialga o'tardi (qotish, 2026-10-07).
      await useBranchStore.getState().hydrate();

      // Resolve the language BEFORE any hideSplash() below, same flash invariant
      // as the lock: the first visible frame must already be in the right
      // language. hydrate() never throws (falls back to the default language).
      await useLangStore.getState().hydrate();
      await useTextSizeStore.getState().hydrate();

      // Resolve the lock state BEFORE any hideSplash() below — the invariant is
      // that the first visible frame already carries the PIN gate, so a
      // returning user never glimpses their dashboard before the lock. hydrate()
      // never throws (fail-closed to 'setup-required').
      await useLockStore.getState().hydrate();

      // Bu sessiya ilova yangilanishidan OLDIN kirgan xodimniki: egasiz eski
      // «Keldim» navbati unga ko'chiriladi (o'chirilmaydi) — lib/formDraft.
      adoptLegacyDraftsForRestoredSession([QUEUE_KEY]);

      // Fast path: seed a cached user and drop the splash right away so a
      // returning user lands on their dashboard without waiting on the network.
      const cached = await readCachedUser();
      if (cached) {
        setUser(cached);
        setLoading(false);
        hideSplash();
      }

      const outcome = await resolveBootstrap();
      if (outcome.status === 'authenticated') {
        setUser(outcome.user);
        setLoading(false);
        setupPushNotifications();
      } else {
        // No valid session. If we had optimistically seeded a cached user,
        // clear it so the guard flips back to the login screen.
        cancelLegacyDraftAdoption();
        await logout({ keepUnsent: true });
        setLoading(false);
      }
      hideSplash();
    })().catch(() => {
      cancelLegacyDraftAdoption();
      // Never leave startup hanging: the root layout keeps the navigator
      // unmounted while isLoading (AuthResolvedGate — deep links), so an
      // unexpected throw here (storage / OTA module) must still release it.
      // The auth state stays whatever was seeded (none → the login screen).
      setLoading(false);
      hideSplash();
    });
    // Store actions are stable; run once on mount (matches the old AuthLoader).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
