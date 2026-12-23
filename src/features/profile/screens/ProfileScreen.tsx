import { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, StyleSheet, Platform } from 'react-native';
import { TextSizePicker } from '@/components/TextSizePicker';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Button, Card, GroupedList, IconCircle, ListRow, SectionHeader, Segmented, Text, Toggle } from '@/ui';
import { useTextSizeStore, scaleOf } from '@/store/textSizeStore';
import Constants from 'expo-constants';
import { useAuthStore } from '@/store/authStore';
import { canSeeTeam, userDisplayName } from '@/utils/roles';
import type { User } from '@/types';
import { usePrefsStore } from '@/store/prefsStore';
import { isWinterSeason } from '@/utils/winter';
import { useLockStore } from '@/store/lockStore';
import { authenticateBiometric } from '@/auth/biometrics';
import { useTheme } from '@/theme/ThemeProvider';
import type { ThemeMode } from '@/theme/ThemeProvider';
import { WEB_PAN_Y } from '@/ui/webText';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { confirm } from '@/lib/confirm';
import { countUnsent } from '@/lib/unsent';
import { Flag } from '@/components/Flag';
import { useLangStore } from '@/store/langStore';
import { LANGUAGES, LANGUAGE_NATIVE_NAME, LANGUAGE_FLAG } from '@/i18n/locales';
import { getRunningOtaInfo } from '@/services/otaUpdates';
import { toast } from '@/lib/toast';
import { getApiErrorMessage } from '@/api/errors';
import { hasSanRole } from '@/features/sanatorium/utils/sanatorium';
import { LoginNameSheet } from '@/features/loginName/LoginNameSheet';
import { canSeeSessions } from '../utils/sessions';
import { getMyFaceLogin, setMyFaceLogin, type MyFaceLogin } from '@/features/faceLogin/api';

// `labelKey` is a profile.* catalog key; the label is resolved via t() at render
// so it follows the active language. `key` stays the ThemeMode enum value.
const THEME_OPTIONS: { key: ThemeMode; labelKey: string }[] = [
  { key: 'system', labelKey: 'profile.themeSystem' },
  { key: 'light', labelKey: 'profile.themeLight' },
  { key: 'dark', labelKey: 'profile.themeDark' },
];

// Xodim kartasi yo'q hisob turining yorlig'i (`profile.accountType.*`). Tur KODI tarjima qilinmaydi.
function accountTypeKey(type?: User['type']): string | null {
  switch (type) {
    case 'master-admin':
      return 'masterAdmin';
    case 'admin':
      return 'admin';
    case 'kpp':
      return 'kpp';
    case 'monitoring':
    case 'monitoring-operator':
      return 'monitoring';
    case 'guest':
      return 'guest';
    default:
      return null;
  }
}

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { user, logout } = useAuthStore();
  const employee = user?.employee;
  // v2 MyProfilePage: xodim kartasi yo'q hisobga (master-admin, admin, kiosk, mehmon) karta
  // amallari yo'q — «Ma'lumotnoma» cheksiz skeletonda, «O'zgartirish» bo'sh formada qolardi.
  const hasCard = !!employee?.id;
  const typeKey = hasCard ? null : accountTypeKey(user?.type);
  // «Faqat bo'ysunuvchilar» — faqat rahbarga (`is_line_manager`, «Mening jamoam» bilan bir xil).
  const manager = canSeeTeam(user);
  const { mode, setMode } = useTheme();
  const { onlySubordinates, setOnlySubordinates, winterLook, setWinterLook } = usePrefsStore();
  const language = useLangStore((s) => s.language);
  const setLanguage = useLangStore((s) => s.setLanguage);
  // Per-field selectors: the lock store also mutates status/failedAttempts on
  // every unlock attempt, and this screen only cares about the biometrics flags.
  const biometricsSupported = useLockStore((s) => s.biometricsSupported);
  const biometricsEnabled = useLockStore((s) => s.biometricsEnabled);
  const setBiometricsEnabled = useLockStore((s) => s.setBiometricsEnabled);
  const isNative = Platform.OS !== 'web';
  const textScale = scaleOf(useTextSizeStore((st) => st.id));
  const ota = getRunningOtaInfo();

  // Rahbar emas, lekin filtr avval yoqilgan bo'lsa — o'chiriladi: aks holda yashirin sozlama
  // tug'ilgan kunlar kabi ro'yxatlarni jimgina bo'shatib qo'yardi.
  useEffect(() => {
    if (user && !manager && onlySubordinates) setOnlySubordinates(false);
  }, [user, manager, onlySubordinates, setOnlySubordinates]);

  const handleBiometricsToggle = async (next: boolean) => {
    if (next) {
      // Only enable after a successful biometric check.
      const ok = await authenticateBiometric();
      if (ok) await setBiometricsEnabled(true);
    } else {
      await setBiometricsEnabled(false);
    }
  };

  // Face login switch: null until loaded (row hidden); a failed load keeps it hidden.
  const [faceState, setFaceState] = useState<MyFaceLogin | null>(null);
  useEffect(() => {
    let alive = true;
    getMyFaceLogin().then((s) => alive && setFaceState(s)).catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const handleFaceToggle = useCallback(async (next: boolean) => {
    const prev = faceState;
    if (!prev) return;
    setFaceState({ ...prev, enabled: next }); // optimistic
    try {
      setFaceState(await setMyFaceLogin(next));
    } catch (e) {
      setFaceState(prev); // roll back
      toast.error(getApiErrorMessage(e, t('errors.actionFailed')));
    }
  }, [faceState, t]);

  const [loginNameOpen, setLoginNameOpen] = useState(false);

  const handleLogout = async () => {
    const unsent = await countUnsent();
    const ok = await confirm({
      title: t('profile.logout'),
      message: unsent ? t('medicalExam.dictation.logoutLoses', { n: unsent }) : t('profile.logoutConfirm'),
      confirmLabel: t('profile.logoutYes'),
      cancelLabel: t('common.cancel'),
      icon: 'logout',
      destructive: true,
    });
    if (!ok) return;
    // logout() flips isAuthenticated → the root Stack.Protected guard
    // redirects to (auth) and clears the tabs history automatically.
    await logout();
  };

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('profile.title')} />
      <ScrollView style={WEB_PAN_Y} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Card style={styles.block}>
          <View style={styles.userRow}>
            <EmployeeAvatar emp={employee ?? { legal_name: userDisplayName(user) ?? undefined }} size={64} />
            <View style={styles.flex}>
              <Text variant="title" numberOfLines={2} grow>
                {userDisplayName(user) || t('profile.userFallback')}
              </Text>
              {(employee?.job_position?.name || typeKey) && (
                <Text variant="label" weight="400" tone="muted" numberOfLines={2} grow>
                  {employee?.job_position?.name ?? t(`profile.accountType.${typeKey}`)}
                </Text>
              )}
            </View>
          </View>
          {hasCard ? (
            <View style={styles.userActions}>
              <Button size="sm" variant="soft" icon="idcard" label={t('profile.reference')} onPress={() => router.push('/profile-detail')} style={styles.action} />
              <Button size="sm" icon="edit" label={t('common.edit')} onPress={() => router.push('/profile-edit')} style={styles.action} />
            </View>
          ) : (
            <Text variant="label" weight="400" tone="muted" style={styles.noCard}>{t('profile.noEmployee')}</Text>
          )}
        </Card>

        {hasCard && (
          <GroupedList style={styles.block}>
            <ListRow
              title={employee?.department?.name || t('profile.orgFallback')}
              titleLines={2}
              subtitle={employee?.organization_branches?.[0]?.name || t('profile.branchFallback')}
              left={<IconCircle icon="building" tone="soft" />}
            />
          </GroupedList>
        )}

        <SectionHeader title={t('profile.sectionAppearance')} />
        <Card style={[styles.block, styles.appearance]}>
          <Segmented
            testID="theme-mode"
            options={THEME_OPTIONS.map((o) => ({ value: o.key, label: t(o.labelKey) }))}
            value={mode}
            onChange={setMode}
          />
          <View style={styles.sizeHead}>
            <Text variant="heading" style={styles.flex}>{t('profile.textSize')}</Text>
            <Text variant="label" tone="muted">{`${Math.floor(textScale * 100)}%`}</Text>
          </View>
          <TextSizePicker />
        </Card>

        <SectionHeader title={t('profile.sectionLanguage')} />
        <GroupedList inset={56} style={styles.block}>
          {LANGUAGES.map((lang) => (
            <ListRow
              key={lang}
              testID={`language-${lang}`}
              title={LANGUAGE_NATIVE_NAME[lang]}
              left={<Flag code={LANGUAGE_FLAG[lang]} size={28} />}
              selected={language === lang}
              onPress={() => setLanguage(lang)}
            />
          ))}
        </GroupedList>

        <SectionHeader title={t('profile.sectionSettings')} />
        <GroupedList inset={68} style={styles.block}>
          {isWinterSeason(new Date()) && (
            <ListRow
              title={t('common.winterLook')}
              titleLines={2}
              subtitle={t('common.winterLookHint')}
              subtitleLines={3}
              left={<IconCircle icon="snow" tone="soft" />}
              right={<Toggle testID="winter-look" value={winterLook} onValueChange={setWinterLook} accessibilityLabel={t('common.winterLook')} />}
            />
          )}
          {manager && (
            <ListRow
              title={t('profile.onlySubordinates')}
              titleLines={2}
              subtitle={t('profile.onlySubordinatesHint')}
              subtitleLines={3}
              left={<IconCircle icon="users" tone="soft" />}
              right={<Toggle value={onlySubordinates} onValueChange={setOnlySubordinates} accessibilityLabel={t('profile.onlySubordinates')} />}
            />
          )}
          {/* Confirms a web sign-in by QR; the web build opens no camera. */}
          {isNative && (
            <ListRow title={t('qrLogin.menu')} titleLines={2} left={<IconCircle icon="idcard" tone="soft" />} onPress={() => router.push('/qr-scan')} />
          )}
          {/* The sanatorium doctor's own treatments and phrases. */}
          {hasSanRole(user, 'doctor') && (
            <ListRow title={t('sanDay.my.title')} titleLines={2} left={<IconCircle icon="checklist" tone="soft" />} onPress={() => router.push('/sanatorium-my-lists')} testID="profile-my-lists" />
          )}
          {/* The username signing in also accepts. A server that does not know the
              field yet leaves it out of `/auth/me`: no row then. */}
          {user?.login_name !== undefined && user.type !== 'external-doctor' && (
            <ListRow
              title={t('loginName.label')}
              subtitle={user.login_name || t('loginName.notSet')}
              left={<IconCircle icon="user" tone="soft" />}
              onPress={() => setLoginNameOpen(true)}
              testID="profile-login-name"
            />
          )}
          {canSeeSessions(user) && (
            <ListRow title={t('profile.sessions.title')} left={<IconCircle icon="system" tone="soft" />} onPress={() => router.push('/sessiyalar')} testID="profile-sessions" />
          )}
          {/* Push diagnostics: a "notification did not arrive" report is checked on the phone, not guessed at. */}
          <ListRow
            title={t('profile.pushDiagnostics')}
            titleLines={2}
            subtitle={t('profile.pushDiagnosticsHint')}
            subtitleLines={3}
            left={<IconCircle icon="bell" tone="soft" />}
            onPress={() => router.push('/push-diagnostics')}
            testID="profile-push-diagnostics"
          />
          {isNative && (
            <ListRow title={t('profile.changePin')} titleLines={2} left={<IconCircle icon="lock" tone="soft" />} onPress={() => router.push('/change-pin')} />
          )}
          {isNative && biometricsSupported && (
            <ListRow
              title={t('profile.biometrics')}
              titleLines={2}
              subtitle={t('profile.biometricsHint')}
              subtitleLines={3}
              left={<IconCircle icon="fingerprint" tone="soft" />}
              right={<Toggle value={biometricsEnabled} onValueChange={handleBiometricsToggle} accessibilityLabel={t('profile.biometrics')} />}
            />
          )}
          {faceState?.available && (
            <ListRow
              testID="profile-face-login"
              title={t('profile.faceLogin')}
              titleLines={2}
              subtitle={faceState.eligible ? t('profile.faceLoginHint') : t('profile.faceLoginUnavailable')}
              subtitleLines={6}
              left={<IconCircle icon="camera" tone="soft" />}
              right={
                <Toggle
                  value={faceState.eligible && faceState.enabled}
                  onValueChange={handleFaceToggle}
                  disabled={!faceState.eligible}
                  accessibilityLabel={t('profile.faceLogin')}
                />
              }
            />
          )}
        </GroupedList>

        <Button variant="dangerGhost" icon="logout" label={t('profile.logout')} onPress={handleLogout} full testID="profile-logout" />

        <Text variant="caption" tone="muted" style={styles.version}>
          {t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}
        </Text>
        <Text variant="caption" tone="muted" style={styles.build}>
          {ota.kind === 'ota' ? t('ota.otaBuild', { date: ota.date ?? '', id: ota.shortId ?? '' }) : t('ota.embeddedBuild')}
        </Text>
      </ScrollView>
      <LoginNameSheet visible={loginNameOpen} onClose={() => setLoginNameOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },
  flex: { flex: 1, minWidth: 0 },
  block: { marginBottom: 12 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  userActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  action: { flexGrow: 1 },
  noCard: { marginTop: 12 },
  appearance: { gap: 10 },
  sizeHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
  version: { textAlign: 'center', marginTop: 16 },
  build: { textAlign: 'center', marginTop: 2 },
});
