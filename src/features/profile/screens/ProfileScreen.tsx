import { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { TextSizePicker } from '@/components/TextSizePicker';
import { Text } from '@/ui/scaled';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Toggle } from '@/ui';
import Constants from 'expo-constants';
import { useAuthStore } from '@/store/authStore';
import { canSeeTeam, userDisplayName } from '@/utils/roles';
import type { User } from '@/types';
import { usePrefsStore } from '@/store/prefsStore';
import { useLockStore } from '@/store/lockStore';
import { authenticateBiometric } from '@/auth/biometrics';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { ThemeMode } from '@/theme/ThemeProvider';
import { Icon, IconName } from '@/components/Icon';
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
const THEME_OPTIONS: { key: ThemeMode; labelKey: string; icon: IconName }[] = [
  { key: 'system', labelKey: 'profile.themeSystem', icon: 'system' },
  { key: 'light', labelKey: 'profile.themeLight', icon: 'sun' },
  { key: 'dark', labelKey: 'profile.themeDark', icon: 'moon' },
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
  const { colors, mode, setMode } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { onlySubordinates, setOnlySubordinates } = usePrefsStore();
  const language = useLangStore((s) => s.language);
  const setLanguage = useLangStore((s) => s.setLanguage);
  // Per-field selectors: the lock store also mutates status/failedAttempts on
  // every unlock attempt, and this screen only cares about the biometrics flags.
  const biometricsSupported = useLockStore((s) => s.biometricsSupported);
  const biometricsEnabled = useLockStore((s) => s.biometricsEnabled);
  const setBiometricsEnabled = useLockStore((s) => s.setBiometricsEnabled);
  const isNative = Platform.OS !== 'web';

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
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* User card */}
        <View style={styles.card}>
          <View style={styles.userRow}>
            <EmployeeAvatar emp={employee ?? { legal_name: userDisplayName(user) ?? undefined }} size={60} />
            <View style={{ flex: 1 }}>
              <Text style={styles.userName} numberOfLines={1}>
                {userDisplayName(user) || t('profile.userFallback')}
              </Text>
              {employee?.job_position?.name ? (
                <Text style={styles.userRole} numberOfLines={1} grow>
                  {employee.job_position.name}
                </Text>
              ) : typeKey ? (
                <Text style={styles.userRole} numberOfLines={1}>
                  {t(`profile.accountType.${typeKey}`)}
                </Text>
              ) : null}
            </View>
          </View>
          {!hasCard ? (
            <Text style={styles.noCard}>{t('profile.noEmployee')}</Text>
          ) : (
          <View style={styles.userActions}>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => router.push('/profile-detail')}
              activeOpacity={0.8}
            >
              <Icon name="idcard" size={17} color={colors.textSecondary} />
              <Text style={styles.actionBtnText}>{t('profile.reference')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, styles.actionBtnPrimary]}
              onPress={() => router.push('/profile-edit')}
              activeOpacity={0.85}
            >
              <Icon name="edit" size={17} color={colors.onPrimary} />
              <Text style={styles.actionBtnPrimaryText}>{t('common.edit')}</Text>
            </TouchableOpacity>
          </View>
          )}
        </View>

        {/* Organization — xodim kartasi bor hisobga */}
        {hasCard && (
        <View style={styles.card}>
          <View style={styles.orgRow}>
            <View style={styles.orgIcon}>
              <Icon name="building" size={22} color={colors.primary} />
            </View>
            <View style={styles.orgInfo}>
              <Text style={styles.orgName} numberOfLines={1} grow>
                {employee?.department?.name || t('profile.orgFallback')}
              </Text>
              <Text style={styles.orgBranch} numberOfLines={1} grow>
                {employee?.organization_branches?.[0]?.name || t('profile.branchFallback')}
              </Text>
            </View>
          </View>
        </View>
        )}

        {/* Appearance */}
        <Text style={styles.sectionLabel}>{t('profile.sectionAppearance')}</Text>
        <View style={styles.card}>
          <View style={styles.segmentRow}>
            {THEME_OPTIONS.map((opt) => {
              const active = mode === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[styles.segment, active && styles.segmentActive]}
                  onPress={() => setMode(opt.key)}
                  activeOpacity={0.8}
                >
                  <Icon name={opt.icon} size={19} color={active ? colors.primary : colors.textSecondary} />
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {t(opt.labelKey)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={styles.textSizeLabel}>{t('profile.textSize')}</Text>
          <TextSizePicker />
        </View>

        {/* Language */}
        <Text style={styles.sectionLabel}>{t('profile.sectionLanguage')}</Text>
        <View style={styles.card}>
          <View style={styles.langGrid}>
            {LANGUAGES.map((lang) => {
              const active = language === lang;
              return (
                <TouchableOpacity
                  key={lang}
                  style={[styles.langOption, active && styles.segmentActive]}
                  onPress={() => setLanguage(lang)}
                  activeOpacity={0.8}
                >
                  <Flag code={LANGUAGE_FLAG[lang]} size={26} />
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {LANGUAGE_NATIVE_NAME[lang]}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Preferences */}
        <Text style={styles.sectionLabel}>{t('profile.sectionSettings')}</Text>
        <View style={styles.card}>
          {manager && (
          <View style={[styles.menuItem, styles.menuItemBorder]}>
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIcon}><Icon name="users" size={18} color={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{t('profile.onlySubordinates')}</Text>
                <Text style={styles.menuHint}>{t('profile.onlySubordinatesHint')}</Text>
              </View>
            </View>
            <Toggle
              value={onlySubordinates}
              onValueChange={setOnlySubordinates}
              accessibilityLabel={t('profile.onlySubordinates')}
            />
          </View>
          )}

          {/* QR orqali web'ga kirishni tasdiqlash (TZ 4.2.3) — faqat qurilmada
              (web varianti kamera ochmaydi). */}
          {isNative && (
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemBorder]}
              onPress={() => router.push('/qr-scan')}
              activeOpacity={0.7}
            >
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="idcard" size={18} color={colors.textSecondary} /></View>
                <Text style={styles.menuLabel}>{t('qrLogin.menu')}</Text>
              </View>
              <View style={styles.menuChevron}>
                <Icon name="chevronRight" size={18} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          )}

          {/* The sanatorium doctor's own treatments and phrases. */}
          {hasSanRole(user, 'doctor') && (
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemBorder]}
              onPress={() => router.push('/sanatorium-my-lists')}
              activeOpacity={0.7}
              accessibilityRole="button"
              testID="profile-my-lists"
            >
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="checklist" size={18} color={colors.textSecondary} /></View>
                <Text style={styles.menuLabel}>{t('sanDay.my.title')}</Text>
              </View>
              <View style={styles.menuChevron}>
                <Icon name="chevronRight" size={18} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          )}

          {/* The username signing in also accepts. A server that does not know the
              field yet leaves it out of `/auth/me`: no row then. */}
          {user?.login_name !== undefined && user.type !== 'external-doctor' && (
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemBorder]}
            onPress={() => setLoginNameOpen(true)}
            activeOpacity={0.7}
            accessibilityRole="button"
            testID="profile-login-name"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIcon}><Icon name="user" size={18} color={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{t('loginName.label')}</Text>
                <Text style={styles.menuHint}>{user?.login_name || t('loginName.notSet')}</Text>
              </View>
            </View>
            <View style={styles.menuChevron}>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>
          )}

          {canSeeSessions(user) && (
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemBorder]}
              onPress={() => router.push('/sessiyalar')}
              activeOpacity={0.7}
              accessibilityRole="button"
              testID="profile-sessions"
            >
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="system" size={18} color={colors.textSecondary} /></View>
                <Text style={styles.menuLabel}>{t('profile.sessions.title')}</Text>
              </View>
              <View style={styles.menuChevron}>
                <Icon name="chevronRight" size={18} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          )}

          {/* Push diagnostics: permission / device token / server registration /
              self-test — so a "notification did not arrive" report can be
              checked on the phone instead of guessed at. */}
          <TouchableOpacity
            style={[styles.menuItem, styles.menuItemBorder]}
            onPress={() => router.push('/push-diagnostics')}
            activeOpacity={0.7}
            testID="profile-push-diagnostics"
          >
            <View style={styles.menuItemLeft}>
              <View style={styles.menuIcon}><Icon name="bell" size={18} color={colors.textSecondary} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.menuLabel}>{t('profile.pushDiagnostics')}</Text>
                <Text style={styles.menuHint}>{t('profile.pushDiagnosticsHint')}</Text>
              </View>
            </View>
            <View style={styles.menuChevron}>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </View>
          </TouchableOpacity>

          {isNative && (
            <TouchableOpacity
              style={[styles.menuItem, styles.menuItemBorder]}
              onPress={() => router.push('/change-pin')}
              activeOpacity={0.7}
            >
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="lock" size={18} color={colors.textSecondary} /></View>
                <Text style={styles.menuLabel}>{t('profile.changePin')}</Text>
              </View>
              <View style={styles.menuChevron}>
                <Icon name="chevronRight" size={18} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          )}

          {isNative && biometricsSupported && (
            <View style={[styles.menuItem, faceState?.available && styles.menuItemBorder]}>
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="fingerprint" size={18} color={colors.textSecondary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuLabel}>{t('profile.biometrics')}</Text>
                  <Text style={styles.menuHint}>{t('profile.biometricsHint')}</Text>
                </View>
              </View>
              <Toggle
                value={biometricsEnabled}
                onValueChange={handleBiometricsToggle}
                accessibilityLabel={t('profile.biometrics')}
              />
            </View>
          )}

          {faceState?.available && (
            <View style={styles.menuItem} testID="profile-face-login">
              <View style={styles.menuItemLeft}>
                <View style={styles.menuIcon}><Icon name="camera" size={18} color={colors.textSecondary} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuLabel}>{t('profile.faceLogin')}</Text>
                  <Text style={styles.menuHint}>
                    {faceState.eligible ? t('profile.faceLoginHint') : t('profile.faceLoginUnavailable')}
                  </Text>
                </View>
              </View>
              <Toggle
                value={faceState.eligible && faceState.enabled}
                onValueChange={handleFaceToggle}
                disabled={!faceState.eligible}
                accessibilityLabel={t('profile.faceLogin')}
              />
            </View>
          )}

        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout} activeOpacity={0.85}>
          <Icon name="logout" size={18} color={colors.error} />
          <Text style={styles.logoutText}>{t('profile.logout')}</Text>
        </TouchableOpacity>

        <Text style={styles.version}>{t('profile.version', { version: Constants.expoConfig?.version ?? '1.0.0' })}</Text>
        {(() => {
          const ota = getRunningOtaInfo();
          const label =
            ota.kind === 'ota'
              ? t('ota.otaBuild', { date: ota.date ?? '', id: ota.shortId ?? '' })
              : t('ota.embeddedBuild');
          return <Text style={styles.otaBuild}>{label}</Text>;
        })()}
      </ScrollView>
      <LoginNameSheet visible={loginNameOpen} onClose={() => setLoginNameOpen(false)} />
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 40 },

    sectionLabel: {
      fontSize: 12, ...ff('800'), color: c.textMuted,
      textTransform: 'uppercase', letterSpacing: 0.6,
      marginTop: 8, marginBottom: 8, marginLeft: 4,
    },

    card: {
      backgroundColor: c.card, borderRadius: 16, padding: 16,
      marginBottom: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder,
    },

    userRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 16 },
    userName: { fontSize: 18, ...ff('900'), color: c.text },
    userRole: { fontSize: 13, color: c.textSecondary, marginTop: 2, ...ff('700') },

    userActions: { flexDirection: 'row', gap: 10 },
    noCard: { fontSize: 13, color: c.textMuted, ...ff('700') },
    actionBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
      gap: 8, paddingVertical: 12, borderRadius: 12,
      backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder,
    },
    actionBtnText: { fontSize: 13, ...ff('800'), color: c.textSecondary },
    actionBtnPrimary: { backgroundColor: c.primary, borderColor: c.primary },
    actionBtnPrimaryText: { fontSize: 13, ...ff('800'), color: c.onPrimary },

    orgRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    orgIcon: {
      width: 46, height: 46, borderRadius: 13,
      backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center',
    },
    orgInfo: { flex: 1 },
    orgName: { fontSize: 15, ...ff('800'), color: c.text },
    orgBranch: { fontSize: 12, color: c.textMuted, marginTop: 2, ...ff('700') },

    textSizeLabel: { fontSize: 13, ...ff('700'), color: c.text, marginTop: 14, marginBottom: 8 },
    segmentRow: { flexDirection: 'row', gap: 8 },
    segment: {
      flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 12,
      backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder,
    },
    segmentActive: { backgroundColor: c.primarySoft, borderColor: c.primary },
    segmentText: { fontSize: 12, ...ff('700'), color: c.textSecondary },
    segmentTextActive: { color: c.primary, ...ff('900') },

    // 2×2 grid for the 4 languages (a single row of 4 is too cramped).
    langGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    langOption: {
      width: '48%', flexGrow: 1, flexDirection: 'row', alignItems: 'center',
      justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12,
      backgroundColor: c.bg, borderWidth: 2, borderColor: c.cardBorder,
    },

    menuItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 14 },
    menuItemBorder: { borderBottomWidth: 2, borderBottomColor: c.cardBorder },
    menuItemLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
    menuIcon: { width: 26, alignItems: 'center' },
    menuLabel: { fontSize: 15, color: c.text, ...ff('700') },
    menuHint: { fontSize: 11, color: c.textMuted, marginTop: 2, ...ff('700') },
    menuValue: { fontSize: 14, color: c.textSecondary, ...ff('700') },
    menuChevron: { marginLeft: 8 },

    logoutBtn: {
      flexDirection: 'row', gap: 8, backgroundColor: c.errorSoft, borderRadius: 14, paddingVertical: 15,
      alignItems: 'center', justifyContent: 'center', marginTop: 8, borderWidth: 1, borderColor: c.error,
    },
    logoutText: { color: c.error, fontSize: 16, ...ff('800') },

    version: { textAlign: 'center', color: c.textMuted, fontSize: 12, marginTop: 16, ...ff('700') },
    otaBuild: { textAlign: 'center', color: c.textMuted, fontSize: 11, marginTop: 2, ...ff('700') },
  });
