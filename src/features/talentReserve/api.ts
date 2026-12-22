import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { TALENT_ACCESS, TALENT_CANDIDATE, TALENT_MY_REFERRALS, TALENT_REFERRAL_DECISION } from '@/api/urls';
import { nextPageParam, PAGE_SIZE, unwrapPage } from '@/lib/pagedList';
import type { CandidateCard, ReferralRow, ReferralStatus, decisionBody } from './utils/referrals';

export const talentKeys = {
  all: ['talent'] as const,
  access: () => [...talentKeys.all, 'access'] as const,
  referrals: (status: string) => [...talentKeys.all, 'my-referrals', status] as const,
  card: (userId: number) => [...talentKeys.all, 'card', userId] as const,
};

export function talentAccessQuery() {
  return queryOptions({
    queryKey: talentKeys.access(),
    queryFn: () => apiClient.get<{ head?: boolean; pending_referrals?: number }>(TALENT_ACCESS).then((r) => r.data),
    staleTime: 60 * 1000,
  });
}

/** `status` '' = all. */
export function myReferralsQuery(status: ReferralStatus | '') {
  return infiniteQueryOptions({
    queryKey: talentKeys.referrals(status),
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      apiClient
        .get(TALENT_MY_REFERRALS, { params: { ...(status ? { status } : {}), page: pageParam, size: PAGE_SIZE } })
        .then((r) => unwrapPage<ReferralRow>(r.data, pageParam, PAGE_SIZE)),
    getNextPageParam: nextPageParam,
    staleTime: 60 * 1000,
  });
}

export function candidateCardQuery(userId: number) {
  return queryOptions({
    queryKey: talentKeys.card(userId),
    enabled: userId > 0,
    queryFn: () => apiClient.get<CandidateCard>(TALENT_CANDIDATE(userId)).then((r) => r.data),
    // Document links are presigned and short-lived.
    staleTime: 60 * 1000,
  });
}

export function decideReferral(id: number, body: Exclude<ReturnType<typeof decisionBody>, string>) {
  return apiClient.post(TALENT_REFERRAL_DECISION(id), body).then((r) => r.data);
}
