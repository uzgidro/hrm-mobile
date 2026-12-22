// The person's own birthday greeting, once a year (web v2 BirthdayGreetingModal). The server decides
// whether today is the day and whether it was already seen; «seen» is reported when it is CLOSED.
// Lives at the root and never opens over another window.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePathname } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getConfirm, subscribeConfirm } from '@/lib/confirm';
import { subscribeModalLayers, topModalLayer } from '@/lib/modalLayer';
import { useAuthStore } from '@/store/authStore';
import { useOpenSheets } from '@/ui/sheetStore';
import { Button, Sheet, Text } from '@/ui';
import { Tomchi } from '@/ui/mascot/Tomchi';
import { birthdayGreetingQuery, markBirthdayGreetingSeen } from '../api/greeting';

/** Shorter than the other root reminders, so they wait for this one rather than open together. */
export const GREETING_QUIET_MS = 800;
/** A nurse is sent here right after signing in; the health check comes first. */
const BUSY_PATHS = ['/sogliq-korigi'];

export function BirthdayGreetingHost({ locked }: { locked: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const eligible = !!user?.employee?.id && !user.password_must_change;
  const options = birthdayGreetingQuery(user?.id, eligible);
  const { data } = useQuery(options);
  const sheets = useOpenSheets((s) => s.count);
  const modal = useSyncExternalStore(subscribeModalLayers, topModalLayer, topModalLayer);
  const asking = useSyncExternalStore(subscribeConfirm, getConfirm, getConfirm);
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const due = eligible && !!data?.show && !locked;
  const busy = sheets > 0 || modal !== null || asking !== null || BUSY_PATHS.includes(pathname);

  useEffect(() => {
    if (!due || open || busy) return undefined;
    const timer = setTimeout(() => setOpen(true), GREETING_QUIET_MS);
    return () => clearTimeout(timer);
  }, [due, open, busy]);

  const close = () => {
    setOpen(false);
    qc.setQueryData(options.queryKey, { show: false });
    void markBirthdayGreetingSeen();
  };

  if (!open || !due) return null;
  return (
    <Sheet visible onClose={close} scroll>
      <View style={styles.body} testID="birthday-greeting">
        <Tomchi mood="happy" size={140} />
        <Text variant="title" accessibilityRole="header" style={styles.center}>{t('birthdays.greeting.title')}</Text>
        {!!data.full_name && <Text variant="heading" tone="brand" style={styles.center}>{data.full_name}</Text>}
        <Text variant="body" tone="muted" style={styles.center}>{t('birthdays.greeting.message')}</Text>
        <Button testID="birthday-greeting-close" label={t('birthdays.greeting.thanks')} onPress={close} full />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: 12, paddingTop: 8, paddingBottom: 4 },
  center: { textAlign: 'center' },
});
