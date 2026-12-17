// Add or change one's own username; signing in then accepts it next to the e-mail.
// Used by the reminder after sign-in (LoginNameHost) and by the profile screen.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { AUTH_ME_LOGIN_NAME } from '@/api/urls';
import { getApiErrorMessage } from '@/api/errors';
import { cleanLoginName, isLoginNameValid, LOGIN_NAME_EXAMPLE, LOGIN_NAME_MAX } from '@/lib/loginName';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { ff } from '@/theme/typography';
import { radii } from '@/theme/tokens';
import { Button, Sheet, Text } from '@/ui';
import { TextInput } from '@/ui/scaled';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** The reminder says «Keyinroq» and where to find the field later. */
  reminder?: boolean;
}

export function LoginNameSheet({ visible, onClose, reminder = false }: Props) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t(reminder ? 'loginName.promptTitle' : 'loginName.label')} scroll>
      {visible && <Body onClose={onClose} reminder={reminder} />}
    </Sheet>
  );
}

function Body({ onClose, reminder }: Omit<Props, 'visible'>) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const user = useAuthStore((s) => s.user);
  const [value, setValue] = useState(user?.login_name ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const email = user?.username?.includes('@') ? user.username : null;

  const submit = async () => {
    if (!isLoginNameValid(value)) return setError(t('errors.login_name_invalid'));
    setError(null);
    setBusy(true);
    try {
      const { data } = await apiClient.put<{ login_name: string }>(AUTH_ME_LOGIN_NAME, { login_name: value });
      const { user: now, setUser } = useAuthStore.getState();
      if (now) setUser({ ...now, login_name: data.login_name, login_name_missing: false });
      toast.success(t('loginName.saved'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.actionFailed')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.body} testID="login-name-form">
      <Text variant="body">{email ? t('loginName.textEmail', { email }) : t('loginName.text')}</Text>
      <TextInput
        style={[styles.input, { backgroundColor: c.card, borderColor: error ? c.error : c.cardBorder, color: c.text }]}
        value={value}
        onChangeText={(v) => {
          setValue(cleanLoginName(v));
          setError(null);
        }}
        placeholder={t('loginName.label')}
        placeholderTextColor={c.textMuted}
        accessibilityLabel={t('loginName.label')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        maxLength={LOGIN_NAME_MAX}
        testID="login-name-input"
      />
      <Text variant="caption" style={{ color: error ? c.error : c.textSecondary }}>
        {error ?? t('loginName.hint', { example: LOGIN_NAME_EXAMPLE })}
      </Text>
      <Button
        testID="login-name-save"
        label={t(user?.login_name ? 'common.save' : 'loginName.add')}
        size="lg"
        full
        loading={busy}
        onPress={submit}
      />
      {reminder && (
        <>
          <Button testID="login-name-later" label={t('loginName.later')} variant="ghost" size="lg" full disabled={busy} onPress={onClose} />
          <Text variant="caption" style={{ color: c.textSecondary }}>{t('loginName.laterHint')}</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12, paddingBottom: 8 },
  input: { borderWidth: 2, borderRadius: radii.md, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, ...ff('700') },
});
