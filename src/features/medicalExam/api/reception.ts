// Reception desk requests. None of them carries clinical text (the server strips it).
import { infiniteQueryOptions, queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { MEDICAL_RECEPTION_CHECK_IN, MEDICAL_RECEPTION_SEARCH, MEDICAL_RECEPTION_TODAY } from '@/api/urls';
import type { Visit, VisitStatus } from '../utils/medicalExam';
import type { CheckInBody, DeskPerson, PersonVisit, TodayAnswer } from '../utils/reception';
import { examKeys, PATIENT_SEARCH_MIN } from './queries';

export const TODAY_SIZE = 25;
export const TODAY_POLL_MS = 15_000;

export const receptionKeys = {
  search: (term: string) => [...examKeys.all, 'reception-search', term] as const,
  today: (status: VisitStatus | '') => [...examKeys.all, 'reception-today', status || 'all'] as const,
};

export const searchReception = (term: string) =>
  apiClient.get<PersonVisit[]>(MEDICAL_RECEPTION_SEARCH, { params: { q: term.trim() } }).then((r) => r.data ?? []);

export const fetchToday = (status: VisitStatus | '', page: number) =>
  apiClient
    .get<TodayAnswer>(MEDICAL_RECEPTION_TODAY, { params: { page, size: TODAY_SIZE, ...(status ? { status } : {}) } })
    .then((r) => r.data);

export const checkIn = (body: CheckInBody) =>
  apiClient.post<{ employee: DeskPerson; visit: Visit }>(MEDICAL_RECEPTION_CHECK_IN, body).then((r) => r.data);

export const nextTodayPage = (last: TodayAnswer): number | undefined =>
  last.page * last.size < last.total ? last.page + 1 : undefined;

export const receptionSearchQuery = (term: string) =>
  queryOptions({
    queryKey: receptionKeys.search(term.trim()),
    queryFn: () => searchReception(term),
    enabled: term.trim().length >= PATIENT_SEARCH_MIN,
  });

export const todayQuery = (status: VisitStatus | '') =>
  infiniteQueryOptions({
    queryKey: receptionKeys.today(status),
    queryFn: ({ pageParam }) => fetchToday(status, pageParam),
    initialPageParam: 1,
    getNextPageParam: nextTodayPage,
    refetchInterval: TODAY_POLL_MS,
  });

export function useCheckIn() {
  const qc = useQueryClient();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: checkIn,
    onSuccess: () => qc.invalidateQueries({ queryKey: examKeys.all }),
  });
}
