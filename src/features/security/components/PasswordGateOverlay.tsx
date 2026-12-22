// The password-rotation gate (2026-09-15) — the LockOverlay pattern applied to
// passwords. `/auth/me` says `password_must_change` when the password is
// older than the server's rotation window (or is an HR-issued temporary one
// while that switch is on); from then on the API answers every other route
// with 403 `password_expired`, so there is nothing else to show. Mounted by
// _layout as a full-screen sibling above the navigator; the only ways out are
// a new password or logging out. A successful change revokes EVERY session on
// the server, so the person is signed out and asked to log in again.
import { useState } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Text } from '@/ui/scaled';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { AUTH_ME_PASSWORD } from '@/api/urls';
import { getApiErrorMessage } from '@/api/errors';
import { useAuthStore } from '@/store/authStore';
import { glass } from '@/theme/tokens';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { PasswordStrengthMeter } from '@/components/PasswordStrengthMeter';
import { checkPassword } from '@/lib/passwordStrength';
import { toast } from '@/lib/toast';
import { Button } from '@/ui/Button';
import { IconCircle } from '@/ui/IconCircle';
import { PasswordInput } from '@/ui/PasswordInput';
import { Wallpaper } from '@/ui/Wallpaper';

export default function PasswordGateOverlay() {
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    if (!current.trim()) return setError(t('password.currentRequired'));
    if (checkPassword(next, user?.username, user?.login_name).failed.length) return setError(t('password.notStrongEnough'));
    if (next !== confirm) return setError(t('password.mismatch'));
    setBusy(true);
    try {
      await apiClient.patch(AUTH_ME_PASSWORD, {
        current_password: current.trim(),
        password: next,
        password_change_warning: false,
      });
      toast.success(t('password.changedRelogin'));
      await logout();
    } catch (e: unknown) {
      const code = (e as { response?: { data?: { code?: string } } })?.response?.data?.code;
      if (code === 'invalid_current_password') setError(t('password.currentWrong'));
      else if (code === 'password_reused') setError(t('password.reused'));
      else if (code === 'weak_password') setError(t('password.notStrongEnough'));
      else setError(getApiErrorMessage(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[StyleSheet.absoluteFill, styles.fill]}>
      <Wallpaper />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.safe} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <View style={styles.badge}>
              <IconCircle icon="lock" size={68} />
            </View>
            <Text style={styles.title}>{t('password.mustChangeTitle')}</Text>
            <Text style={styles.subtitle}>
              {user?.password_expired ? t('password.mustChangeExpired') : t('password.mustChangeTemporary')}
            </Text>

            <View style={styles.form}>
              <Text style={styles.label}>{t('password.current')}</Text>
              <PasswordInput
                value={current}
                onChangeText={setCurrent}
                placeholder="••••••••"
                accessibilityLabel={t('password.current')}
                textContentType="password"
              />

              {/* The new password and its repeat are shown together: they are compared by eye. */}
              <Text style={styles.label}>{t('password.new')}</Text>
              <PasswordInput
                value={next}
                onChangeText={setNext}
                visible={show}
                onVisibleChange={setShow}
                placeholder="••••••••"
                accessibilityLabel={t('password.new')}
                textContentType="newPassword"
              />
              <PasswordStrengthMeter value={next} username={user?.username} loginName={user?.login_name} />

              <Text style={styles.label}>{t('password.confirm')}</Text>
              <PasswordInput
                value={confirm}
                onChangeText={setConfirm}
                visible={show}
                onVisibleChange={setShow}
                placeholder="••••••••"
                accessibilityLabel={t('password.confirm')}
                textContentType="newPassword"
              />

              {error && <Text style={styles.error}>{error}</Text>}

              <Button label={t('password.save')} onPress={submit} loading={busy} size="lg" full style={styles.save} />
              <Button label={t('password.logout')} icon="logout" variant="neutral" onPress={() => void logout()} disabled={busy} full />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    fill: { zIndex: 1000, elevation: 1000 },
    safe: { flex: 1 },
    scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 24, width: '100%', maxWidth: 520, alignSelf: 'center' },
    badge: { alignSelf: 'center', marginBottom: 14 },
    title: { fontSize: 28, lineHeight: 34, ...ff('900'), color: c.text, textAlign: 'center', marginBottom: 6 },
    subtitle: { fontSize: 17, lineHeight: 22, color: c.textSecondary, textAlign: 'center', marginBottom: 20 },
    form: { ...glass(c), borderRadius: 30, padding: 18, gap: 8 },
    label: { fontSize: 15, ...ff('800'), color: c.text, marginTop: 6, marginLeft: 4 },
    error: { color: c.error, fontSize: 15, marginTop: 4, ...ff('700') },
    save: { marginTop: 12 },
  });
