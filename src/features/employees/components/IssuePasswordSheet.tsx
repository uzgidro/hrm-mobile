// «Parolni yangilash» (web v2 `SetPasswordModal`): confirm, then the password is shown once.
// Mount it only while open — unmounting is what drops the password. The screen that opens it
// calls `useSensitiveScreen`, which the sheet's window inherits.
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { copyText } from '@/lib/clipboard';
import { toast } from '@/lib/toast';
import { FormInput } from '@/components/FormInput';
import { useLockStore } from '@/store/lockStore';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, Sheet, Text } from '@/ui';
import { issuePassword, passwordMailStatusQuery, type IssuedPassword } from '../api/accounts';
import { mailLine } from '../utils/passwordMail';

const POLL_MS = 4000;
const MAIL_WAIT_MS = 90000;

export function IssuePasswordSheet({
  employeeId,
  name,
  email,
  isSelf,
  onClose,
}: {
  employeeId: number;
  name: string;
  email?: string | null;
  /** Renewing one's own password needs the current one (server rule). */
  isSelf: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [issued, setIssued] = useState<IssuedPassword | null>(null);
  const [current, setCurrent] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitedTooLong, setWaitedTooLong] = useState(false);
  // A native modal draws above the app lock, so the sheet hides while the app is locked.
  const lockStatus = useLockStore((s) => s.status);
  const appLocked = lockStatus === 'locked' || lockStatus === 'setup-required';

  const taskId = issued?.task_id ?? null;
  const mail = useQuery({
    ...passwordMailStatusQuery(employeeId, taskId),
    gcTime: 0,
    refetchInterval: (q) => (!waitedTooLong && (q.state.data ?? 'pending') === 'pending' ? POLL_MS : false),
  });

  useEffect(() => {
    if (!taskId) return undefined;
    const timer = setTimeout(() => setWaitedTooLong(true), MAIL_WAIT_MS);
    return () => clearTimeout(timer);
  }, [taskId]);

  const submit = async () => {
    setError(null);
    setPending(true);
    try {
      setIssued(await issuePassword(employeeId, isSelf ? current : undefined));
      setCurrent('');
    } catch (e) {
      setError(getApiErrorMessage(e, t('employees.account.passwordError')));
    } finally {
      setPending(false);
    }
  };

  const copy = () => {
    if (issued && copyText(issued.password, { secret: true })) toast.success(t('employees.account.copied'));
    else toast.error(t('employees.account.copyFailed'));
  };

  const line = issued ? mailLine(issued, mail.data, waitedTooLong) : null;
  const lineColor = line
    ? { success: c.success, danger: c.danger, warning: c.warning, muted: c.fgMuted }[line.tone]
    : undefined;

  // While the request runs, and once the password is on screen, a stray tap must not close it.
  const locked = pending || !!issued;

  return (
    <Sheet
      visible={!appLocked}
      scroll
      onClose={locked ? () => {} : onClose}
      title={locked ? undefined : t('employees.account.password')}
    >
      {!issued ? (
        <View style={styles.body}>
          <Text variant="heading">{t('employees.account.passwordQuestion', { name })}</Text>
          <Text variant="body" tone="muted">{t('employees.account.passwordExplain')}</Text>
          <Text variant="body" tone={email ? 'muted' : undefined} style={email ? undefined : { color: c.warning }}>
            {email ? t('employees.account.mailTo', { email }) : t('employees.account.mail.noEmail')}
          </Text>
          {isSelf && (
            <FormInput
              label={t('employees.account.currentPassword')}
              value={current}
              onChangeText={setCurrent}
              secureTextEntry
              testID="current-password"
            />
          )}
          {error ? <Text variant="body" style={{ color: c.danger }}>{error}</Text> : null}
          <Button
            label={t('employees.account.passwordConfirm')}
            onPress={() => void submit()}
            loading={pending}
            disabled={isSelf && !current}
            full
            testID="password-confirm"
          />
          <Button label={t('common.cancel')} variant="neutral" onPress={onClose} disabled={pending} full />
        </View>
      ) : (
        <View style={styles.body}>
          <Text variant="heading">{t('employees.account.newPassword', { name })}</Text>
          <Text
            selectable
            variant="title"
            testID="issued-password"
            style={[styles.password, { backgroundColor: c.surface2, color: c.fg }]}
          >
            {issued.password}
          </Text>
          <Button label={t('employees.account.copy')} variant="soft" onPress={copy} full testID="password-copy" />
          {line && (
            <Text variant="body" style={{ color: lineColor }} testID="password-mail">
              {t(`employees.account.mail.${line.key}`, { email: issued.email ?? '' })}
            </Text>
          )}
          <Text variant="caption" tone="muted">{t('employees.account.issuedHint')}</Text>
          <Button label={t('common.done')} onPress={onClose} full testID="password-done" />
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 12 },
  password: { textAlign: 'center', padding: 14, borderRadius: 12, letterSpacing: 2 },
});
