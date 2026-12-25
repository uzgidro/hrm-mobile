import { create } from 'zustand';
import { storage } from '../api/storage';
import { setAccessToken, setRefreshToken, clearTokens } from '../api/authToken';
import { useLockStore } from './lockStore';
import { teardownPushNotifications } from '../auth/push';
import { revokeServerSession } from '../auth/session';
import { User } from '../types';
import { clearOwnerDrafts, getDraftOwner, setDraftOwner } from '../lib/formDraft';
import { CLIP_FILES, INDEX as UNSENT_KEY, dropUnsent, forgetUnsent } from '../lib/unsent';
import { QUEUE_KEY } from '../features/checkin/lib/queue';
import { endActionSession } from '../services/actionLog/queue';
import { closeScreen } from '../services/actionLog/screen';

const USER_CACHE_KEY = 'cached_user';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  setUser: (user: User) => void;
  login: (accessToken: string, refreshToken: string, user: User) => Promise<void>;
  /** `keepUnsent`: the session was refused, the person did not choose to leave — their unsent work waits for their next sign-in. */
  logout: (opts?: { keepUnsent?: boolean }) => Promise<void>;
  setLoading: (v: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  isLoading: true,

  setUser: (user) => {
    storage.setItem(USER_CACHE_KEY, JSON.stringify(user)).catch(() => {});
    set({ user, isAuthenticated: true });
  },

  login: async (accessToken, refreshToken, user) => {
    // Route token writes through authToken so the in-memory cache stays in sync.
    await setAccessToken(accessToken);
    await setRefreshToken(refreshToken);
    await storage.setItem(USER_CACHE_KEY, JSON.stringify(user));
    // Start every login from a clean lock: if a prior user was killed without
    // logging out, their PIN record must not carry over to whoever logs in now.
    await useLockStore.getState().reset();
    set({ user, isAuthenticated: true, isLoading: false });
  },

  logout: async (opts) => {
    // Send what this person did while their token still works, then wipe it.
    closeScreen();
    await endActionSession(opts?.keepUnsent);
    // Unbind the push token FIRST — the DELETE call needs the bearer token that
    // clearTokens() is about to wipe. Without this the row stayed bound to the
    // employee who logged out, so the next notification for them woke up a
    // phone that now belongs to someone else. Never blocks logout.
    await teardownPushNotifications();
    // Revoke the server session while the tokens still exist (web parity).
    await revokeServerSession();
    await clearTokens();
    await storage.deleteItem(USER_CACHE_KEY);
    // Shu xodimning qoralamalari keyingi foydalanuvchiga qolmasin. Yuborilmagan
    // «Keldim» navbati esa saqlanadi — u egasiga bog'langan va faqat o'sha xodim
    // qayta kirganda yuboriladi.
    if (opts?.keepUnsent) {
      await dropUnsent('cache', '');
      await clearOwnerDrafts(getDraftOwner(), [QUEUE_KEY, UNSENT_KEY], CLIP_FILES);
    } else {
      await clearOwnerDrafts(getDraftOwner(), [QUEUE_KEY]);
    }
    forgetUnsent();
    // Wipe the PIN/biometrics footprint so the next user can't inherit a lock.
    // lockStore never imports authStore, so this one-way dependency is cycle-free.
    await useLockStore.getState().reset();
    set({ user: null, isAuthenticated: false });
  },

  setLoading: (v) => set({ isLoading: v }),
}));

export { USER_CACHE_KEY };

// Qoralama/navbat egasi har doim joriy sessiyaga teng: login, setUser va
// bootstrap (keshdagi foydalanuvchi) — hammasi shu store orqali o'tadi.
setDraftOwner(useAuthStore.getState().user?.id);
useAuthStore.subscribe((s) => setDraftOwner(s.user?.id));

/** See `User.colleague_detail_ids`: whether a person's row may open anything. */
export function canOpenPerson(ids: number[] | null | undefined, id: number | null | undefined): boolean {
  return !ids || (id != null && ids.includes(id));
}

export function useCanOpenPerson(): (id: number | null | undefined) => boolean {
  const ids = useAuthStore((s) => s.user?.colleague_detail_ids);
  return (id) => canOpenPerson(ids, id);
}
