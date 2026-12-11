// Phrase chips, the weekly summary tiles and the settings switch of the 2026-12-11 round.
import React, { useState } from 'react';
import { Text } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { PhraseChips } from '../components/PhraseChips';
import { WeekSummary } from '../components/WeekSummary';
import { StepWho } from '../simple/wizard/StepWho';
import { emptyState, memberFromGuest } from '../simple/wizard/state';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) }, useLocalSearchParams: () => ({}) }));

const has = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const Field = ({ initial = '' }: { initial?: string }) => {
  const [v, setV] = useState(initial);
  return <><PhraseChips field="complaint" value={v} onChange={setV} testID="ph" /><Text testID="val">{v}</Text></>;
};

const mock = new MockAdapter(apiClient);
describe('phrase chips', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: { type: 'employee', sanatorium_roles: ['doctor'] } as never, isAuthenticated: true } as never);
  });
  afterEach(() => mock.reset());
  const phrases = Array.from({ length: 8 }, (_, i) => ({ id: i + 1, field: 'complaint', text: `Ibora ${i + 1}`, used_count: i }));
  it('shows six, «Yana 2» opens the rest, a tap appends and counts the use', async () => {
    mock.onGet('sanatorium/my-phrases').reply(200, phrases);
    mock.onPost('sanatorium/my-phrases/8/use').reply(200, {});
    const { findByTestId, queryByTestId, getByTestId } = await renderWithProviders(<Field initial="Yo‘tal." />);
    await fireEvent.press(await findByTestId('ph-8'));
    await waitFor(() => expect(getByTestId('val')).toHaveTextContent(has('Yo‘tal. Ibora 8')));
    await waitFor(() => expect(mock.history.post.some((r) => r.url === 'sanatorium/my-phrases/8/use')).toBe(true));
    expect(queryByTestId('ph-1')).toBeNull();
    await fireEvent.press(getByTestId('ph-more'));
    expect(await findByTestId('ph-1')).toBeTruthy();
  });
  it('«Saqlash» keeps a typed text as a new phrase', async () => {
    mock.onGet('sanatorium/my-phrases').reply(200, []);
    mock.onPost('sanatorium/my-phrases').reply(200, { id: 9, field: 'complaint', text: 'Yangi ibora', used_count: 0 });
    const { findByTestId } = await renderWithProviders(<Field initial="Yangi ibora" />);
    await fireEvent.press(await findByTestId('ph-save'));
    await waitFor(() => expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ field: 'complaint', text: 'Yangi ibora' }));
  });
  it('an older server: nothing is drawn', async () => {
    mock.onGet('sanatorium/my-phrases').reply(404, { detail: 'Not Found' });
    const { queryByTestId } = await renderWithProviders(<Field initial="Matn" />);
    await waitFor(() => expect(mock.history.get.some((r) => r.url === 'sanatorium/my-phrases')).toBe(true));
    expect(queryByTestId('ph')).toBeNull();
    expect(queryByTestId('ph-save')).toBeNull();
  });
});

describe('weekly summary', () => {
  beforeEach(async () => { await i18n.changeLanguage('uz-Latn'); });
  afterEach(() => mock.reset());
  const week = (over: Record<string, unknown> = {}) => ({
    from: '2026-11-30', to: '2026-12-06', finished: true,
    current: { occupancy_percent: 78.4, arrivals: 12, departures: 10, early_leaves: 1, revenue: '12300000', rating: 4.6, ratings: 5 },
    previous: { occupancy_percent: 80, arrivals: 10, departures: 10, early_leaves: 0, revenue: '10000000', rating: 4.5, ratings: 3 },
    change: { occupancy_percent: -1.6, rating: 0.1, arrivals: 20, departures: 0, revenue: 23, ...over }, debt_now: '850000',
  });
  it('tiles with the change; «nothing to compare» where the server sent null', async () => {
    mock.onGet('sanatorium/weekly-summary').reply(200, week({ revenue: null }));
    const { findByTestId } = await renderWithProviders(<WeekSummary />);
    expect(await findByTestId('week-arrivals')).toHaveTextContent(has('+20%'));
    expect(await findByTestId('week-occupancy')).toHaveTextContent(has('−1,6'));
    expect(await findByTestId('week-revenue')).toHaveTextContent(has('—'));
    expect(await findByTestId('week-revenue')).toHaveTextContent(has('12,3 mln'));
  });
  it('previous week asks the server for the day before', async () => {
    mock.onGet('sanatorium/weekly-summary').reply(200, week());
    const { findByTestId } = await renderWithProviders(<WeekSummary />);
    await fireEvent.press(await findByTestId('week-prev'));
    await waitFor(() => expect(mock.history.get.some((r) => (r.params as { day?: string } | undefined)?.day === '2026-11-23')).toBe(true));
  });
  it('an older server: the block is not drawn', async () => {
    mock.onGet('sanatorium/weekly-summary').reply(404, { detail: 'Not Found' });
    const { queryByTestId } = await renderWithProviders(<WeekSummary />);
    await waitFor(() => expect(mock.history.get).toHaveLength(1));
    await waitFor(() => expect(queryByTestId('week-summary-loading')).toBeNull());
    expect(queryByTestId('week-summary')).toBeNull();
  });
});

describe('wizard: same as last time', () => {
  const last = { from: '2026-05-12', to: '2026-05-22', nights: 10, guest_type: 'rest', doctor: { id: 3, full_name: 'Dr Ali' }, nurse: null, room: null, with_meals: true, diet: null, diet_note: null };
  const Host = ({ onSet }: { onSet: (p: Record<string, unknown>) => void }) => {
    const [s, setS] = React.useState({ ...emptyState('2026-12-11'), members: [memberFromGuest({ id: 5, full_name: 'Karimova N' })] });
    const set = (p: Record<string, unknown>) => { onSet(p); setS((cur) => ({ ...cur, ...p })); };
    return <StepWho s={s} set={set} limit={14} percent={50} infant={3} showErrors={false} />;
  };
  beforeEach(async () => { await i18n.changeLanguage('uz-Latn'); });
  afterEach(() => mock.reset());
  it('a known guest with an earlier stay gets the card; the button fills the state', async () => {
    mock.onGet('sanatorium/guests/5/last-stay').reply(200, { count: 2, last });
    const onSet = jest.fn();
    const { findByTestId } = await renderWithProviders(<Host onSet={onSet} />);
    expect(await findByTestId('last-stay-text')).toHaveTextContent(has('12.05.2026 – 22.05.2026'));
    await fireEvent.press(await findByTestId('last-stay-apply'));
    expect(onSet).toHaveBeenCalledWith(expect.objectContaining({ guestType: 'rest', doctorId: 3, wantDoctor: true, end: '2026-12-21' }));
    expect(await findByTestId('last-stay-applied')).toBeTruthy();
  });
  it('no earlier stay or an older server: no card', async () => {
    mock.onGet('sanatorium/guests/5/last-stay').reply(404, { detail: 'Not Found' });
    const { queryByTestId } = await renderWithProviders(<Host onSet={jest.fn()} />);
    await waitFor(() => expect(mock.history.get.some((r) => r.url === 'sanatorium/guests/5/last-stay')).toBe(true));
    expect(queryByTestId('last-stay')).toBeNull();
  });
});
