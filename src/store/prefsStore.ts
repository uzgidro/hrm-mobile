import { create } from 'zustand';
import { storage } from '../api/storage';

const ONLY_SUBORDINATES_KEY = 'pref_only_subordinates';
const LOGIN_NAME_LATER_KEY = 'login_name_later';

interface PrefsState {
  onlySubordinates: boolean;
  /** «Keyinroq» on the username reminder, until the server has it (`LoginNameHost`). */
  loginNameLater: boolean;
  hydrated: boolean;
  setOnlySubordinates: (v: boolean) => void;
  setLoginNameLater: (v: boolean) => void;
  hydrate: () => Promise<void>;
}

export const usePrefsStore = create<PrefsState>((set) => ({
  onlySubordinates: false,
  loginNameLater: false,
  hydrated: false,

  setOnlySubordinates: (v) => {
    set({ onlySubordinates: v });
    storage.setItem(ONLY_SUBORDINATES_KEY, v ? '1' : '0').catch(() => {});
  },

  setLoginNameLater: (v) => {
    set({ loginNameLater: v });
    storage.setItem(LOGIN_NAME_LATER_KEY, v ? '1' : '0').catch(() => {});
  },

  hydrate: async () => {
    try {
      const [saved, later] = await Promise.all([
        storage.getItem(ONLY_SUBORDINATES_KEY),
        storage.getItem(LOGIN_NAME_LATER_KEY),
      ]);
      set({ onlySubordinates: saved === '1', loginNameLater: later === '1', hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
}));
