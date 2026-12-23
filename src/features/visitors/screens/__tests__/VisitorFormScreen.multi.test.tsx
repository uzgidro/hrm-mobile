// Several guests for one visit: each is posted on their own, a refused one
// stays in the form and is the only one sent again.
import React from 'react';
import { fireEvent, waitFor } from '@testing-library/react-native';
import MockAdapter from 'axios-mock-adapter';
import { router } from 'expo-router';
import { apiClient } from '@/api/client';
import { VISITORS_LIST } from '@/api/urls';
import { renderWithProviders } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import VisitorFormScreen from '../VisitorFormScreen';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

const NAME = 'Azimov Jasur Shamsiyevich';
let mock: MockAdapter;
let refuse: string | null;
beforeEach(() => {
  jest.clearAllMocks();
  refuse = null;
  let id = 0;
  mock = new MockAdapter(apiClient);
  mock.onPost(VISITORS_LIST).reply((cfg) => {
    const name = JSON.parse(cfg.data).legal_name;
    if (name === refuse) return [422, { code: 'validation_error', message: 'Rad etildi' }];
    id += 1;
    return [200, { id, legal_name: name, qr_path: `https://qr.test/${id}.png` }];
  });
  mock.onAny().reply(200, []);
  useAuthStore.setState({ user: { type: 'employee', employee: { id: 1 } } as any, isAuthenticated: true } as any);
});
afterEach(() => mock.restore());

const names = () => mock.history.post.map((r) => JSON.parse(r.data).legal_name);
const press = (el: any) => fireEvent.press(el);

it('saves two guests and shows a QR card for each', async () => {
  const s = await renderWithProviders(<VisitorFormScreen />);
  await fireEvent.changeText(await s.findByPlaceholderText(NAME), 'Ali');
  await press(s.getByTestId('visitor-add-external'));
  await fireEvent.changeText(s.getByPlaceholderText(NAME), 'Vali');
  await press(s.getByText('2 ta mehmonni saqlash'));
  await waitFor(() => expect(s.getByText("2 ta mehmon qo'shildi")).toBeTruthy());
  expect(names()).toEqual(['Ali', 'Vali']);
  expect(s.getByTestId('visitor-saved-1')).toBeTruthy();
  expect(s.getByTestId('visitor-saved-2')).toBeTruthy();
});

it('keeps only the refused guest for the next try', async () => {
  refuse = 'Ali';
  const s = await renderWithProviders(<VisitorFormScreen />);
  await fireEvent.changeText(await s.findByPlaceholderText(NAME), 'Ali');
  await press(s.getByTestId('visitor-add-external'));
  await fireEvent.changeText(s.getByPlaceholderText(NAME), 'Vali');
  await press(s.getByText('2 ta mehmonni saqlash'));
  await waitFor(() => expect(s.getByPlaceholderText(NAME).props.value).toBe('Ali'));
  refuse = null;
  await press(s.getByText('Saqlash'));
  await waitFor(() => expect(s.getByText("2 ta mehmon qo'shildi")).toBeTruthy());
  expect(names()).toEqual(['Ali', 'Vali', 'Ali']);
});

it('one guest still opens their card; an empty form cannot add another', async () => {
  const s = await renderWithProviders(<VisitorFormScreen />);
  await press(await s.findByTestId('visitor-add-employee'));
  expect(s.queryByTestId('visitor-other-0')).toBeNull();
  await fireEvent.changeText(s.getByPlaceholderText(NAME), 'Ali');
  await press(s.getByText('Saqlash'));
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/mehmon-detail', params: { id: '1' } }));
});
