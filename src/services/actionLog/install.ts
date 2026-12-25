// Wires the journal to the app once, at start: whose events these are, the background flush, and
// the system calls that leave the React tree (links, share, print, native alerts).
import { Alert, AppState, Linking, Platform, Share, type AlertButton } from 'react-native';
import { useAuthStore } from '@/store/authStore';
import { getToasts, subscribeToasts } from '@/lib/toast';
import { isPicking, trackCopy, trackOpen, trackPrint } from './events';
import { currentPage, flush, persistNow, setActionOwner, track } from './queue';
import { appHidden, appShown, reopenScreen } from './screen';

let installed = false;

/** Shorter trips out of the app (a permission dialog, a glance at a notification) are noise. */
export const AWAY_FROM_MS = 10_000;
let hiddenAt: number | null = null;

function follow(userId: number | null | undefined): void {
  const id = userId ?? null;
  void setActionOwner(id);
  if (id != null) reopenScreen();
}

export function installActionLog(): void {
  if (installed) return;
  installed = true;
  follow(useAuthStore.getState().user?.id);
  useAuthStore.subscribe((s, prev) => {
    if (s.user?.id !== prev.user?.id) follow(s.user?.id);
  });

  // Every message the app shows, whatever raised it.
  let lastToast = 0;
  subscribeToasts(() => {
    for (const t of getToasts()) {
      if (t.id <= lastToast) continue;
      lastToast = t.id;
      track('NOTICE', { target: t.message, data: { tone: t.kind } });
    }
  });

  if (Platform.OS !== 'web') {
    try {
      // iOS and Android 14+; older Android says nothing without a permission we do not ask for.
      const capture = require('expo-screen-capture') as typeof import('expo-screen-capture');
      capture.addScreenshotListener(() => track('SHORTCUT', { target: 'PrintScreen' }));
    } catch {
      /* an old build without the module */
    }
  }

  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      appShown();
      const seconds = hiddenAt == null ? 0 : Math.round((Date.now() - hiddenAt) / 1000);
      hiddenAt = null;
      if (seconds * 1000 >= AWAY_FROM_MS) track('AWAY', { data: { seconds } });
      void flush();
    } else if (state === 'background') {
      if (!isPicking()) hiddenAt = Date.now();
      appHidden();
      persistNow();
      // In a browser this is the tab being hidden or closed: let the request outlive it.
      void flush({ keepalive: Platform.OS === 'web' });
    }
  });

  try {
    const openURL = Linking.openURL.bind(Linking);
    Linking.openURL = (url: string) => {
      trackOpen(url);
      return openURL(url);
    };
    const share = Share.share.bind(Share);
    Share.share = (content, options) => {
      // What is shared may hold a password: record the act only.
      trackCopy(undefined, 'Ulashish');
      return share(content, options);
    };
    const alert = Alert.alert.bind(Alert);
    Alert.alert = (title, message, buttons, options) => {
      // A native dialog is outside the React tree: hear its buttons here.
      const wrapped = buttons?.map((b: AlertButton) => ({
        ...b,
        onPress: (value?: string) => {
          track('CLICK', { target: b.text, place: `Oyna: ${title}`, data: { kind: 'button' }, page: currentPage() });
          (b.onPress as ((v?: string) => void) | undefined)?.(value);
        },
      }));
      // A dialog with no choice to make is a notice; a question is heard through its buttons.
      if (!buttons || buttons.length < 2) track('NOTICE', { target: title, data: { tone: 'info' } });
      alert(title, message, wrapped, options);
    };
    const w = globalThis as { print?: () => void };
    if (Platform.OS === 'web' && w.print) {
      const print = w.print.bind(globalThis);
      w.print = () => {
        trackPrint();
        print();
      };
    }
  } catch {
    /* a frozen system object only costs these few events */
  }
}
