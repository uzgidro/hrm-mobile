// Self-registration from the login screen (web v2 RegisterPage): three steps, then the new guest
// account is signed in and lands on the registration status screen.
import React, { useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from '@/lib/imagePicker';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { isAxiosError } from 'axios';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { PasswordStrengthMeter } from '@/components/PasswordStrengthMeter';
import { Env } from '@/config/env';
import { cleanLoginName, LOGIN_NAME_EXAMPLE, LOGIN_NAME_MAX } from '@/lib/loginName';
import { ensureMediaLibraryAccess } from '@/lib/mediaLibraryAccess';
import { toast } from '@/lib/toast';
import { Button, Card, Chip, ErrorState, PageHeader, ProgressBar, Screen, Skeleton, Text, Toggle } from '@/ui';
import { uzPhoneFromInput } from '@/utils/phone';
import { registerOptionsQuery, signInNewAccount, useSubmitRegistration, type RegisterOptions } from '../api/register';
import { Pick } from '../components/Pick';
import {
  buildRegisterBody,
  EMPTY_FORM,
  MASKS,
  ofBranch,
  PHOTO_MAX_BYTES,
  REGISTER_ERRORS,
  STEPS,
  validateStep,
  type RegisterForm,
} from '../utils/register';

const ONEID_SETTINGS_URL = 'https://id.egov.uz/oz/settings';
const open = (url: string) => void Linking.openURL(url).catch(() => {});

export default function RegisterScreen() {
  const { t } = useTranslation();
  const options = useQuery(registerOptionsQuery());

  return (
    <Screen edges={['top', 'bottom']} maxWidth={560} persistTaps testID="register-screen">
      <PageHeader title={t('regStatus.form.title')} />
      {options.isError && !options.data ? (
        <ErrorState onRetry={() => options.refetch()} />
      ) : options.isPending ? (
        <Skeleton height={320} />
      ) : options.data.manual_enabled ? (
        <Wizard options={options.data} />
      ) : (
        <OneIdOnly enabled={options.data.oneid_enabled !== false} />
      )}
    </Screen>
  );
}

/**
 * The server makes OneID accounts only in the browser flow (its mobile flow refuses unknown
 * people), so the app sends the person to the web page.
 */
function OneIdOnly({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation();
  return (
    <Card>
      <View style={styles.form}>
        {enabled ? (
          <>
            <Text variant="body">{t('regStatus.form.oneIdWeb')}</Text>
            <Text variant="caption" tone="muted">
              {t('regStatus.form.oneIdVerify')}
            </Text>
            <Button testID="register-web" label={t('regStatus.form.openWeb')} full onPress={() => open(`${Env.webUrl}/register`)} />
            <Button label={t('regStatus.form.checkOneId')} variant="link" onPress={() => open(ONEID_SETTINGS_URL)} />
          </>
        ) : (
          <Text variant="body">{t('regStatus.form.oneIdOff')}</Text>
        )}
      </View>
    </Card>
  );
}

function Wizard({ options }: { options: RegisterOptions }) {
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<RegisterForm>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const submit = useSubmitRegistration();

  const set = (p: Partial<RegisterForm>) => {
    setForm((f) => ({ ...f, ...p }));
    setError(null);
  };
  const text = (key: keyof RegisterForm, label: string, extra: Partial<React.ComponentProps<typeof FormInput>> = {}) => (
    <FormInput
      testID={`register-${key}`}
      label={label}
      value={form[key] as string}
      onChangeText={(v) => set({ [key]: v })}
      {...extra}
    />
  );
  const date = (key: 'birth_date' | 'passport_issue_date' | 'passport_expiry_date', label: string) =>
    text(key, label, {
      onChangeText: (v) => set({ [key]: MASKS.date(v) }),
      placeholder: t('regStatus.form.datePlaceholder'),
      keyboardType: 'number-pad',
    });
  const pick = (
    key: 'birth_country_id' | 'nationality_id' | 'citizenship_id',
    label: string,
    list: RegisterOptions['countries'],
  ) => (
    <Pick
      testID={`register-${key}`}
      label={label}
      value={form[key]}
      options={list}
      placeholder={t('regStatus.form.notSelected')}
      onChange={(id) => set({ [key]: id })}
    />
  );

  const pickPhoto = async () => {
    if (!(await ensureMediaLibraryAccess())) return toast.error(t('regStatus.form.photoPermission'));
    const res = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [3, 4], quality: 0.7, base64: true });
    const asset = res.canceled ? null : res.assets?.[0];
    if (!asset?.base64) return;
    if ((asset.base64.length * 3) / 4 > PHOTO_MAX_BYTES) return setError(t('regStatus.form.errPhotoBig'));
    set({ photo_base64: `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` });
  };

  const next = () => {
    const problem = validateStep(form, step);
    if (problem) return setError(t(problem));
    setError(null);
    setStep(step + 1);
  };

  const send = async () => {
    const problem = validateStep(form, 2);
    if (problem) return setError(t(problem));
    setError(null);
    try {
      await submit.mutateAsync(buildRegisterBody(form));
    } catch (e) {
      const code = isAxiosError(e) ? (e.response?.data as { code?: string } | undefined)?.code : undefined;
      const key = code ? REGISTER_ERRORS[code] : undefined;
      return setError(key ? t(key) : getApiErrorMessage(e, t('regStatus.form.errFailed')));
    }
    setDone(true);
    setSigningIn(true);
    await signInNewAccount(form.username, form.password);
    setSigningIn(false);
  };

  if (done) {
    return (
      <Card title={t('regStatus.form.doneTitle')} icon="check" tint="green">
        <View style={styles.form} testID="register-done">
          <Text variant="body">{t('regStatus.form.doneText')}</Text>
          <Button
            testID="register-to-login"
            label={t('regStatus.form.toLogin')}
            full
            loading={signingIn}
            onPress={() => router.back()}
          />
        </View>
      </Card>
    );
  }

  return (
    <View style={styles.form}>
      <Text variant="caption" tone="muted">
        {t('regStatus.form.subtitle')}
      </Text>
      <Text variant="label" testID="register-step">
        {`${step + 1}/${STEPS.length} · ${t(`regStatus.form.step_${STEPS[step]!}`)}`}
      </Text>
      <ProgressBar value={(step + 1) / STEPS.length} />

      {step === 0 && (
        <>
          {text('last_name', t('regStatus.form.lastName'), { required: true, maxLength: 100 })}
          {text('first_name', t('regStatus.form.firstName'), { required: true, maxLength: 100 })}
          {text('middle_name', t('regStatus.form.middleName'), { maxLength: 100 })}
          {date('birth_date', t('regStatus.form.birthDate'))}
          <Text variant="label" tone="muted">
            {t('regStatus.form.gender')}
          </Text>
          <View style={styles.chips}>
            {[1, 2].map((g) => (
              <Chip
                key={g}
                testID={`register-gender-${g}`}
                label={t(g === 1 ? 'regStatus.form.male' : 'regStatus.form.female')}
                selected={form.gender === g}
                onPress={() => set({ gender: form.gender === g ? null : g })}
              />
            ))}
          </View>
          {text('phone_number', t('regStatus.form.phone'), {
            onChangeText: (v) => set({ phone_number: uzPhoneFromInput(v) }),
            keyboardType: 'phone-pad',
          })}
          {text('birth_place', t('regStatus.form.birthPlace'), { maxLength: 255 })}
          {pick('birth_country_id', t('regStatus.form.birthCountry'), options.countries)}
          {pick('nationality_id', t('regStatus.form.nationality'), options.nationalities)}
          {pick('citizenship_id', t('regStatus.form.citizenship'), options.citizenships)}
          {text('address', t('regStatus.form.address'), { multiline: true, maxLength: 500 })}
        </>
      )}

      {step === 1 && (
        <>
          {text('pinfl', t('regStatus.form.pinfl'), {
            onChangeText: (v) => set({ pinfl: MASKS.pinfl(v) }),
            placeholder: t('regStatus.form.pinflHint'),
            keyboardType: 'number-pad',
          })}
          {text('inn', t('regStatus.form.inn'), {
            onChangeText: (v) => set({ inn: MASKS.inn(v) }),
            placeholder: t('regStatus.form.innHint'),
            keyboardType: 'number-pad',
          })}
          {text('passport_number', t('regStatus.form.passport'), {
            onChangeText: (v) => set({ passport_number: MASKS.passport_number(v) }),
            placeholder: 'AA1234567',
          })}
          {text('passport_issued_by', t('regStatus.form.passportIssuedBy'), { maxLength: 255 })}
          {date('passport_issue_date', t('regStatus.form.passportIssueDate'))}
          {date('passport_expiry_date', t('regStatus.form.passportExpiryDate'))}
          <Text variant="label" tone="muted">
            {t('regStatus.form.photo')}
          </Text>
          <Text variant="caption" tone="subtle">
            {t('regStatus.form.photoHint')}
          </Text>
          {form.photo_base64 ? (
            <View style={styles.photoRow}>
              <Image source={{ uri: form.photo_base64 }} style={styles.photo} accessibilityLabel={t('regStatus.form.photo')} />
              <Button label={t('common.delete')} variant="dangerGhost" onPress={() => set({ photo_base64: '' })} />
            </View>
          ) : (
            <Button testID="register-photo" label={t('regStatus.form.upload')} variant="soft" icon="camera" onPress={() => void pickPhoto()} />
          )}
        </>
      )}

      {step === 2 && (
        <>
          {text('username', t('loginName.label'), {
            onChangeText: (v) => set({ username: cleanLoginName(v) }),
            required: true,
            maxLength: LOGIN_NAME_MAX,
          })}
          <Text variant="caption" tone="subtle">
            {t('loginName.hint', { example: LOGIN_NAME_EXAMPLE })}
          </Text>
          {text('email', t('regStatus.form.email'), { required: true, keyboardType: 'email-address', maxLength: 255 })}
          {text('password', t('regStatus.form.password'), {
            required: true,
            secureTextEntry: true,
            placeholder: t('regStatus.form.passwordHint'),
            maxLength: 128,
          })}
          <PasswordStrengthMeter value={form.password} username={form.email} loginName={form.username} />
          {text('password2', t('regStatus.form.passwordRepeat'), { required: true, secureTextEntry: true, maxLength: 128 })}
          <View style={styles.switchRow}>
            <Text variant="body" style={styles.flex}>
              {t('regStatus.form.isEmployee')}
            </Text>
            <Toggle
              testID="register-is-employee"
              value={form.is_uge_employee}
              onValueChange={(v) => set({ is_uge_employee: v })}
              accessibilityLabel={t('regStatus.form.isEmployee')}
            />
          </View>
          <Text variant="caption" tone="subtle">
            {t('regStatus.form.isEmployeeHint')}
          </Text>
          {form.is_uge_employee && (
            <>
              <Pick
                testID="register-branch"
                label={t('regStatus.form.branch')}
                value={form.claimed_branch_id}
                options={options.branches}
                placeholder={t('regStatus.form.notSelected')}
                // A department or position of the former branch must not stay.
                onChange={(id) => set({ claimed_branch_id: id, claimed_department_id: null, claimed_job_position_id: null })}
              />
              <Pick
                testID="register-department"
                label={t('regStatus.form.department')}
                value={form.claimed_department_id}
                options={ofBranch(options.departments, form.claimed_branch_id)}
                disabled={!form.claimed_branch_id}
                placeholder={t('regStatus.form.notSelected')}
                onChange={(id) => set({ claimed_department_id: id })}
              />
              <Pick
                testID="register-position"
                label={t('regStatus.form.position')}
                value={form.claimed_job_position_id}
                options={ofBranch(options.job_positions, form.claimed_branch_id)}
                disabled={!form.claimed_branch_id}
                placeholder={t('regStatus.form.notSelected')}
                onChange={(id) => set({ claimed_job_position_id: id })}
              />
            </>
          )}
        </>
      )}

      {!!error && (
        <Text variant="label" tone="danger" testID="register-error" accessibilityRole="alert">
          {error}
        </Text>
      )}
      {step < STEPS.length - 1 ? (
        <Button testID="register-next" label={t('regStatus.form.next')} full onPress={next} />
      ) : (
        <Button testID="register-submit" label={t('regStatus.form.submit')} full loading={submit.isPending} onPress={() => void send()} />
      )}
      {step > 0 && (
        <Button
          testID="register-back"
          label={t('regStatus.form.previous')}
          variant="ghost"
          full
          onPress={() => {
            setError(null);
            setStep(step - 1);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 80, height: 106, borderRadius: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex: { flex: 1 },
});
