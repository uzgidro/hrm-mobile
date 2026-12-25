// INPUT: the field's name and how many characters it holds when the person leaves it. Never the
// text. A secret field (password, one-time code) does not even give the length.
import { useCallback, useEffect, useRef } from 'react';
import type { TextInputProps } from 'react-native';
import { currentPage, track } from './queue';
import { fiberOfEvent, fieldLabel, resolvePress } from './resolve';

const SECRET_TYPES = new Set(['password', 'newPassword', 'oneTimeCode']);
const SECRET_COMPLETE = /password|one-time-code|sms-otp/;

export function isSecretField(p: TextInputProps & { actionSecret?: boolean }): boolean {
  return !!(
    p.actionSecret ||
    p.secureTextEntry ||
    SECRET_TYPES.has(p.textContentType ?? '') ||
    SECRET_COMPLETE.test(p.autoComplete ?? '')
  );
}

type Field = { name?: string; place?: string; page: { path: string; title: string } };

export function useInputLog(props: TextInputProps & { actionSecret?: boolean }) {
  const field = useRef<Field | null>(null);
  /** Set only by typing: passing through a filled field is not an input. */
  const length = useRef<number | null>(null);
  const secret = isSecretField(props);
  const secretRef = useRef(secret);
  const { onFocus, onBlur, onChangeText, accessibilityLabel, placeholder } = props;

  useEffect(() => {
    // A password shown with the «eye» is still a password.
    if (secret) secretRef.current = true;
  }, [secret]);

  const commit = useCallback(() => {
    const n = length.current;
    length.current = null;
    if (n === null) return;
    const f = field.current;
    track('INPUT', {
      page: f?.page,
      target: f?.name,
      place: f?.place,
      data: secretRef.current ? {} : { length: n },
    });
  }, []);
  // Submitting a form can unmount a field that never blurred.
  useEffect(() => commit, [commit]);

  const remember = (e: unknown) => {
    try {
      const fiber = fiberOfEvent(e);
      field.current = {
        name: accessibilityLabel ?? fieldLabel(fiber) ?? placeholder,
        place: resolvePress(fiber).place,
        page: { ...currentPage() },
      };
    } catch {
      field.current = { name: accessibilityLabel ?? placeholder, page: { ...currentPage() } };
    }
  };

  return {
    onFocus: ((e) => {
      remember(e);
      onFocus?.(e);
    }) as NonNullable<TextInputProps['onFocus']>,
    onBlur: ((e) => {
      commit();
      onBlur?.(e);
    }) as NonNullable<TextInputProps['onBlur']>,
    onChangeText: (text: string) => {
      field.current ??= { name: accessibilityLabel ?? placeholder, page: { ...currentPage() } };
      length.current = text.length;
      onChangeText?.(text);
    },
  };
}
