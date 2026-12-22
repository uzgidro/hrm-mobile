import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { TALENT_ACCESS, TALENT_CANDIDATE, TALENT_MY_REFERRALS, TALENT_REFERRAL_DECISION } from '@/api/urls';
import i18n from '@/i18n';
import { confirm } from '@/lib/confirm';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { canAccessPage } from '@/utils/roles';
import { routeForNotification } from '@/services/notifications';
import { candidateCardQuery, decideReferral, myReferralsQuery } from '../api';
import CandidateScreen from '../screens/CandidateScreen';
import ReferralsScreen from '../screens/ReferralsScreen';
import { answerableReferrals, decisionBody, yearsRange } from '../utils/referrals';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ id: '50' }),
}));
jest.mock('@/lib/confirm', () => ({ ...jest.requireActual('@/lib/confirm'), confirm: jest.fn() }));

const referral = {
  id: 11, department_id: 9, department_name: 'IT', status: 'pending', created_at: '2026-12-01T10:00:00Z',
};
const card = {
  mode: 'head',
  profile: { identity: { full_name: 'Nomzod Bir', phone_number: '998901234567' }, about: 'Haqida' },
  tests: [{ id: 1, course_title: 'Kirish testi', status: 'finished', score: 80, passed: true, violation_count: 0 }],
  referrals: [referral],
};

const mock = new MockAdapter(apiClient);
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  useAuthStore.setState({ user: { id: 3, headed_department_ids: [9], employee: { id: 7 } } as never, isAuthenticated: true } as never);
});
afterEach(() => mock.reset());

describe('referral rules and requests', () => {
  it('a manager who also heads a department answers only its referrals', () => {
    const all = { mode: 'manage', referrals: [referral, { ...referral, id: 12, department_id: 4 }] } as never;
    expect(answerableReferrals(all, [9]).map((r) => r.id)).toEqual([11]);
    expect(answerableReferrals(all, null)).toEqual([]);
  });
  it('declining needs a reason; an empty comment is left out', () => {
    expect(decisionBody('declined', ' ')).toBe('comment_required');
    expect(decisionBody('interested', ' ')).toEqual({ decision: 'interested' });
    expect(decisionBody('interview', ' ertaga ')).toEqual({ decision: 'interview', comment: 'ertaga' });
    expect(yearsRange('2001', null)).toBe('2001 – …');
  });
  it('sends the documented requests', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    mock.onGet(TALENT_MY_REFERRALS).reply(200, { items: [], total: 0, page: 1, size: 20 });
    mock.onGet(TALENT_CANDIDATE(50)).reply(200, card);
    mock.onPost(TALENT_REFERRAL_DECISION(11)).replyOnce(200, {});
    await qc.fetchInfiniteQuery(myReferralsQuery('pending'));
    expect(mock.history.get[0].params).toMatchObject({ status: 'pending', page: 1 });
    await qc.fetchQuery(candidateCardQuery(50));
    await decideReferral(11, { decision: 'interested' });
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ decision: 'interested' });
    mock.onPost(TALENT_REFERRAL_DECISION(11)).reply(403);
    await expect(decideReferral(11, { decision: 'interested' })).rejects.toBeTruthy();
    qc.clear();
  });
  it('entry point for department heads only; the push opens the card', () => {
    expect(canAccessPage({ id: 3, type: 'employee', employee: { id: 7 }, headed_department_ids: [9] } as never, 'talentReferrals')).toBe(true);
    expect(canAccessPage({ id: 3, type: 'employee', employee: { id: 7 } } as never, 'talentReferrals')).toBe(false);
    expect(routeForNotification({ type: 'talent_referral', candidate_user_id: 50 })).toBe('/nomzod?id=50');
    expect(routeForNotification({ notification_type: 'talent_referral' })).toBe('/nomzodlar');
    expect(routeForNotification({ type: 'talent_referral_decision' })).toBeNull();
  });
});

describe('screens', () => {
  it('lists the referrals', async () => {
    mock.onGet(TALENT_ACCESS).reply(200, { head: true, pending_referrals: 1 });
    mock.onGet(TALENT_MY_REFERRALS).reply(200, {
      items: [{ ...referral, user_id: 50, full_name: 'Nomzod Bir' }], total: 1, page: 1, size: 20,
    });
    await renderWithProviders(<ReferralsScreen />);
    expect(await screen.findByText('Nomzod Bir')).toBeTruthy();
  });

  it('requires a reason to decline, confirms, then posts', async () => {
    mock.onGet(TALENT_CANDIDATE(50)).reply(200, card);
    mock.onPost(TALENT_REFERRAL_DECISION(11)).reply(200, {});
    (confirm as jest.Mock).mockResolvedValue(true);
    await renderWithProviders(<CandidateScreen />);
    await screen.findByText('Kirish testi');
    await fireEvent.press(screen.getByTestId('decision-declined'));
    expect(await screen.findByText(i18n.t('talent.reasonRequired'))).toBeTruthy();
    expect(mock.history.post).toHaveLength(0);
    await fireEvent.changeText(screen.getByTestId('decision-comment'), 'Tajriba yetarli emas');
    await fireEvent.press(screen.getByTestId('decision-declined'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ decision: 'declined', comment: 'Tajriba yetarli emas' });
  });

  it('a failed load offers retry', async () => {
    mock.onGet(TALENT_CANDIDATE(50)).reply(500);
    await renderWithProviders(<CandidateScreen />);
    expect(await screen.findByText(i18n.t('common.retry'))).toBeTruthy();
  });
});
