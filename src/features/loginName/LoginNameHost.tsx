// The reminder for a signed-in person who has no username yet. «Keyinroq» hides
// it until the next sign-in (`sessionCleanup` drops the flag); the same sheet
// stays in the profile. Lives at the root and never opens over another sheet.
import { useEffect, useState } from 'react';
import { useAuthStore } from '@/store/authStore';
import { usePrefsStore } from '@/store/prefsStore';
import { useOpenSheets } from '@/ui/sheetStore';
import { LoginNameSheet } from './LoginNameSheet';

/** How long the screen must stay free of other sheets before it opens (ms). */
export const REMINDER_QUIET_MS = 2500;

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

  const close = () => {
    setOpen(false);
    if (useAuthStore.getState().user?.login_name_missing) setLater(true);
  };
  return <LoginNameSheet visible={open && due} onClose={close} reminder />;
}
