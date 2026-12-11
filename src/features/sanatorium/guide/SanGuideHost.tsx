// The introduction to the sanatorium: the offer (a bottom sheet) and the walk (one card per step).
// The server remembers the answer: «Boshlash» is never offered again, «Keyinroq» (or closing the sheet) once more the
// next day. The host lives at the root so it sees every sanatorium screen, and it never opens over another sheet.
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Button, ProgressBar, Sheet, Text } from '@/ui';
import { useOpenSheets } from '@/ui/sheetStore';
import { guideQuery, useGuideAnswer } from './api';
import { useGuideWalk } from './guideStore';
import { guideRole, guideSteps } from './steps';
import { useSanFeatures } from '../utils/features';
import { isSanReadOnly, sanRoles, todayIso } from '../utils/sanatorium';
import { isExternalDoctorUser } from '../utils/staffParity';

/** How long the screen must stay free of other sheets before the offer shows (ms). */
export const OFFER_QUIET_MS = 1500;

export function useGuideState() {
  const user = useAuthStore((s) => s.user);
  const isAuth = useAuthStore((s) => s.isAuthenticated);
  const staff = isAuth && sanRoles(user).length > 0 && !user?.password_must_change;
  const day = todayIso();
  const q = useQuery(guideQuery(user?.id, day, staff));
  return { user, staff, day, q, answer: useGuideAnswer(user?.id, day) };
}

export function SanGuideHost() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { user, staff, q, answer } = useGuideState();
  const walking = useGuideWalk((s) => s.open);
  const hide = useGuideWalk((s) => s.hide);
  const sheets = useOpenSheets((s) => s.count);
  const [offer, setOffer] = useState(false);
  const here = pathname === '/sanatorium' || pathname.startsWith('/sanatorium-');
  const wanted = staff && !!q.data?.offer && here && !walking;

  // Never over another window: wait until the screen has been free for a moment.
  useEffect(() => {
    if (!wanted || offer || sheets > 0) return undefined;
    const timer = setTimeout(() => setOffer(true), OFFER_QUIET_MS);
    return () => clearTimeout(timer);
  }, [wanted, offer, sheets]);

  // Started from the menu entry or the page help before the offer was answered: that is «Boshlash» as well.
  const pending = walking && !!q.data?.offer;
  useEffect(() => { if (pending) answer('start'); }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!staff) return null;
  const roles = sanRoles(user);
  const role = guideRole(roles, isSanReadOnly(user));
  const decide = (action: 'start' | 'later') => {
    setOffer(false);
    answer(action);
    if (action === 'start') useGuideWalk.getState().show();
  };
  return (
    <>
      <Sheet visible={offer && wanted} onClose={() => decide('later')} title={t('sanGuide.offerT')}>
        <OfferBody role={role} onStart={() => decide('start')} onLater={() => decide('later')} />
      </Sheet>
      <Sheet visible={walking} onClose={hide} title={t('sanGuide.entry')}>
        {walking && <Walk onClose={hide} />}
      </Sheet>
    </>
  );
}

function OfferBody({ role, onStart, onLater }: { role: string; onStart: () => void; onLater: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <View style={styles.body} testID="guide-offer">
      <Text variant="body">{t('sanGuide.offer', { role: t(`sanatorium.role.${role}` as never) })}</Text>
      {([['board', 'offer1'], ['plus', 'offer2'], ['clock', 'offer3']] as const).map(([icon, k]) => (
        <View key={k} style={styles.point}>
          <View style={[styles.badge, { backgroundColor: c.brandSoft }]}><Icon name={icon} size={22} color={c.brandStrong} /></View>
          <Text variant="body" style={styles.flex}>{t(`sanGuide.${k}`)}</Text>
        </View>
      ))}
      <Button testID="guide-start" label={t('sanGuide.start')} size="lg" full onPress={onStart} />
      <Button testID="guide-later" label={t('sanGuide.later')} variant="ghost" size="lg" full onPress={onLater} />
    </View>
  );
}

/** One card per step: icon, title, a short text, progress and the buttons. */
function Walk({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { on } = useSanFeatures();
  const steps = useMemo(
    () => guideSteps({ roles: sanRoles(user), readOnly: isSanReadOnly(user), external: isExternalDoctorUser(user), on }, t),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, t],
  );
  const [i, setI] = useState(0);
  const step = steps[i];
  if (!step) return null;
  const last = i === steps.length - 1;
  return (
    <View style={styles.body} testID="guide-walk">
      <View style={styles.progress}>
        <Text variant="label" tone="muted" testID="guide-progress">{t('sanGuide.progress', { n: i + 1, total: steps.length })}</Text>
        <View style={styles.flex}><ProgressBar value={(i + 1) / steps.length} /></View>
      </View>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.border }]} testID={`guide-step-${step.id}`}>
        <View style={[styles.badge, { backgroundColor: c.brandSoft }]}><Icon name={step.icon} size={26} color={c.brandStrong} /></View>
        <Text variant="heading" accessibilityRole="header" testID="guide-step-title">{step.title}</Text>
        <Text variant="body" testID="guide-step-text">{step.text}</Text>
        {!!step.route && (
          <Button
            testID="guide-open-section" label={t('sanGuide.openSection')} variant="soft" icon="chevronRight" full
            onPress={() => { onClose(); router.push(step.route as never); }}
          />
        )}
      </View>
      <View style={styles.nav}>
        <Button testID="guide-back" label={t('sanGuide.back')} variant="soft" size="lg" disabled={i === 0} onPress={() => setI((v) => Math.max(0, v - 1))} />
        <View style={styles.flex}>
          <Button
            testID={last ? 'guide-finish' : 'guide-next'} label={t(last ? 'sanGuide.finish' : 'sanGuide.next')} size="lg" full
            onPress={() => (last ? onClose() : setI((v) => v + 1))}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 8 },
  flex: { flex: 1 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 44, height: 44, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center' },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  card: { borderWidth: 1, borderRadius: radii.lg, padding: 16, gap: 10 },
  nav: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
