import { queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { EMPLOYEE_BIRTHDAY_GREETING, EMPLOYEE_BIRTHDAY_GREETING_SEEN } from '@/api/urls';

export interface BirthdayGreeting {
  show?: boolean;
  full_name?: string | null;
}

export function birthdayGreetingQuery(userId: number | undefined, enabled: boolean) {
  return queryOptions({
    queryKey: ['birthday-greeting', userId ?? null] as const,
    enabled,
    queryFn: () => apiClient.get<BirthdayGreeting>(EMPLOYEE_BIRTHDAY_GREETING).then((r) => r.data),
    staleTime: 6 * 60 * 60 * 1000,
    // A greeting is never worth an error message.
    meta: { skipErrorToast: true },
  });
}

/** Best effort: if it fails the greeting just appears once more. */
export function markBirthdayGreetingSeen(): Promise<void> {
  return apiClient.post(EMPLOYEE_BIRTHDAY_GREETING_SEEN).then(
    () => undefined,
    () => undefined,
  );
}
