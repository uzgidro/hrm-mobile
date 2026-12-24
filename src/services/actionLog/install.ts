// Wires the journal to the app once, at start: whose events these are, the background flush, and
// the system calls that leave the React tree (links, share, print, native alerts).
import { Alert, AppState, Linking, Platform, Share, type AlertButton } from 'react-native';
import { useAuthStore } from '@/store/authStore';
import { trackCopy, trackOpen, trackPrint } from './events';
import { currentPage, flush, persistNow, setActionOwner, track } from './queue';
import { appHidden, appShown, reopenScreen } from './screen';

let installed = false;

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

  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      appShown();
      void flush();
    } else if (state === 'background') {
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
