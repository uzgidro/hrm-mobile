import { create } from 'zustand';
import { storage } from '../api/storage';

const ONLY_SUBORDINATES_KEY = 'pref_only_subordinates';
const LOGIN_NAME_LATER_KEY = 'login_name_later';
const WINTER_LOOK_KEY = 'pref_winter_look';
const NEW_YEAR_CLOSED_KEY = 'new_year_closed';

interface PrefsState {
  onlySubordinates: boolean;
  /** «Keyinroq» on the username reminder, until the server has it (`LoginNameHost`). */
  loginNameLater: boolean;
  /** Snow and New Year drawings in season; on unless the person turned them off. */
  winterLook: boolean;
  /** The year whose greeting was closed on this device. */
  newYearClosed: number;
  hydrated: boolean;
  setOnlySubordinates: (v: boolean) => void;
  setLoginNameLater: (v: boolean) => void;
  setWinterLook: (v: boolean) => void;
  closeNewYear: (year: number) => void;
  hydrate: () => Promise<void>;
}

export const usePrefsStore = create<PrefsState>((set) => ({
  onlySubordinates: false,
  loginNameLater: false,
  winterLook: true,
  newYearClosed: 0,
  hydrated: false,

  setOnlySubordinates: (v) => {
    set({ onlySubordinates: v });
    storage.setItem(ONLY_SUBORDINATES_KEY, v ? '1' : '0').catch(() => {});
  },

  setLoginNameLater: (v) => {
    set({ loginNameLater: v });
    storage.setItem(LOGIN_NAME_LATER_KEY, v ? '1' : '0').catch(() => {});
  },

  setWinterLook: (v) => {
    set({ winterLook: v });
    storage.setItem(WINTER_LOOK_KEY, v ? '1' : '0').catch(() => {});
  },

  closeNewYear: (year) => {
    set({ newYearClosed: year });
    storage.setItem(NEW_YEAR_CLOSED_KEY, String(year)).catch(() => {});
  },

  hydrate: async () => {
    try {
      const [saved, later, winter, closed] = await Promise.all([
        storage.getItem(ONLY_SUBORDINATES_KEY),
        storage.getItem(LOGIN_NAME_LATER_KEY),
        storage.getItem(WINTER_LOOK_KEY),
        storage.getItem(NEW_YEAR_CLOSED_KEY),
      ]);
      set({ onlySubordinates: saved === '1', loginNameLater: later === '1', winterLook: winter !== '0', newYearClosed: Number(closed) || 0, hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
}));
