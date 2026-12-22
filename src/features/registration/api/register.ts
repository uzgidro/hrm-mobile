// The public sign-up endpoints (web v2 `useRegistration`, sent without a session).
import { queryOptions, useMutation } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { AUTH_LOGIN, AUTH_REGISTER, AUTH_REGISTER_OPTIONS, USER_INFO } from '@/api/urls';
import { setupPushNotifications } from '@/auth/push';
import { useAuthStore } from '@/store/authStore';
import type { User } from '@/types';
import type { buildRegisterBody, RegisterOption } from '../utils/register';

export type RegisterOptions = {
  countries: RegisterOption[];
  nationalities: RegisterOption[];
  citizenships: RegisterOption[];
  branches: RegisterOption[];
  departments: RegisterOption[];
  job_positions: RegisterOption[];
  oneid_enabled?: boolean;
  /** The typed form is open only when the administrator switched it on. */
  manual_enabled?: boolean;
};

export const registerOptionsQuery = () =>
  queryOptions({
    queryKey: ['register-options'],
    queryFn: () => apiClient.get<RegisterOptions>(AUTH_REGISTER_OPTIONS).then((r) => r.data),
    staleTime: 30 * 60_000,
  });

export const useSubmitRegistration = () =>
  useMutation({
    mutationFn: (body: ReturnType<typeof buildRegisterBody>) => apiClient.post(AUTH_REGISTER, body).then((r) => r.data),
    meta: { skipErrorToast: true },
  });

/**
 * Sign in with the account just made, as the login form does. A refusal (for example a CAPTCHA
 * demand) is left to the login screen: returns false.
 */
export async function signInNewAccount(username: string, password: string): Promise<boolean> {
  try {
    const form = new URLSearchParams({ username, password: password.trim() });
    const { data } = await apiClient.post(AUTH_LOGIN, form.toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'device-name': 'HRM Mobile', 'device-type': 'mobile' },
    });
    const me = await apiClient.get<User>(USER_INFO, { headers: { Authorization: `Bearer ${data.access_token}` } });
    await useAuthStore.getState().login(data.access_token, data.refresh_token, me.data);
    void setupPushNotifications();
    return true;
  } catch {
    return false;
  }
}
