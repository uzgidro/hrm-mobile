// The reminder for a signed-in person who has no username yet, shown ONCE per
// account: the server remembers «Keyinroq», so neither the next sign-in nor the
// web asks again. The phone's own flag only covers an answer that has not reached
// the server (`sessionCleanup` drops it). The same sheet stays in the profile. Lives at the root and never opens over another sheet.
import { useEffect, useState } from 'react';
import { apiClient } from '@/api/client';
import { AUTH_ME_ASKED } from '@/api/urls';
import { useAuthStore } from '@/store/authStore';
import { usePrefsStore } from '@/store/prefsStore';
import { useOpenSheets } from '@/ui/sheetStore';
import { LoginNameSheet } from './LoginNameSheet';

/** How long the screen must stay free of other sheets before it opens (ms). */
export const REMINDER_QUIET_MS = 2500;

async function tellServer(): Promise<void> {
  const id = useAuthStore.getState().user?.id;
  try {
    await apiClient.post(AUTH_ME_ASKED, { prompt: 'login_name' });
  } catch {
    return; // Offline, or an older server: tried again on the next start.
  }
  const { user, setUser } = useAuthStore.getState();
  if (user && user.id === id) setUser({ ...user, login_name_missing: false });
}

export function LoginNameHost({ locked }: { locked: boolean }) {
  const missing = useAuthStore((s) => !!s.user?.login_name_missing && !s.user.password_must_change);
  const hydrated = usePrefsStore((s) => s.hydrated);
  const later = usePrefsStore((s) => s.loginNameLater);
  const setLater = usePrefsStore((s) => s.setLoginNameLater);
  const sheets = useOpenSheets((s) => s.count);
  const [open, setOpen] = useState(false);
  const due = missing && hydrated && !later && !locked;

  useEffect(() => {
    if (!due || open || sheets > 0) return undefined;
    const timer = setTimeout(() => setOpen(true), REMINDER_QUIET_MS);
    return () => clearTimeout(timer);
  }, [due, open, sheets]);

  useEffect(() => {
    if (missing && hydrated && later) void tellServer();
  }, [missing, hydrated, later]);

  const close = () => {
    setOpen(false);
    if (useAuthStore.getState().user?.login_name_missing) setLater(true);
  };
  return <LoginNameSheet visible={open && due} onClose={close} reminder />;
}
