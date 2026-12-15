// «Telegram botni ulash» on the home screens of the module: hidden when the server has nothing to offer, the link
// opens Telegram on this phone, and the old link of the same person is not taken for the new one.
import React from 'react';
import { Linking } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { act } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { SANATORIUM_STAFF_LINK } from '@/api/urls';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { StaffBotCard } from '../components/StaffBotCard';

const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn() };
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: (...a: unknown[]) => mockToast.success(...a), error: (...a: unknown[]) => mockToast.error(...a), info: (...a: unknown[]) => mockToast.info(...a) } }));
let mockConfirm = true;
jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(mockConfirm)) }));

const URL = 'https://t.me/test_bot?start=s_abc';
const off = { available: true, linked: false, name: null, linked_at: null };
const on = { available: true, linked: true, name: 'Dr T', linked_at: '2026-12-15T09:00:00' };
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe('staff bot card', () => {
  const mock = new MockAdapter(apiClient);
  let open: jest.SpyInstance;
  beforeEach(async () => {
    Object.values(mockToast).forEach((f) => f.mockClear());
    mockConfirm = true;
    open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    await i18n.changeLanguage('uz-Latn');
  });
  afterEach(() => { mock.reset(); open.mockRestore(); });

  it.each([
    ['an older server', 404, undefined],
    ['no bot token or the section is off', 200, { ...off, available: false }],
  ])('is not drawn: %s', async (_name, code, body) => {
    mock.onGet(SANATORIUM_STAFF_LINK).reply(code as number, body);
    const r = await renderWithProviders(<StaffBotCard />);
    await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(0));
    await flush();
    expect(r.queryByTestId('staff-bot')).toBeNull();
  });

  it('asks the server for a link and opens Telegram on this phone', async () => {
    mock.onGet(SANATORIUM_STAFF_LINK).reply(200, off);
    mock.onPost(SANATORIUM_STAFF_LINK).reply(200, { url: URL, expires_in: 600 });
    const r = await renderWithProviders(<StaffBotCard />);
    await fireEvent.press(await r.findByTestId('staff-bot'));
    await fireEvent.press(await r.findByTestId('staff-bot-connect'));
    await waitFor(() => expect(open).toHaveBeenCalledWith(URL));
    expect(r.getByTestId('staff-bot-waiting')).toBeTruthy();
    expect(r.queryByTestId('staff-bot-unlink')).toBeNull();
    expect(mockToast.success).not.toHaveBeenCalled();
    await r.unmount();
  });

  it('moving to another Telegram waits for the NEW link and disconnects only after the question', async () => {
    mock.onGet(SANATORIUM_STAFF_LINK).reply(200, on);
    mock.onPost(SANATORIUM_STAFF_LINK).reply(200, { url: URL, expires_in: 600 });
    mock.onDelete(SANATORIUM_STAFF_LINK).reply(204);
    const r = await renderWithProviders(<StaffBotCard />);
    await fireEvent.press(await r.findByTestId('staff-bot'));
    expect(await r.findByTestId('staff-bot-linked')).toBeTruthy();
    await fireEvent.press(r.getByTestId('staff-bot-connect'));
    await r.findByTestId('staff-bot-waiting');
    expect(mockToast.success).not.toHaveBeenCalled();
    mockConfirm = false;
    await fireEvent.press(r.getByTestId('staff-bot-unlink'));
    await flush();
    expect(mock.history.delete.length).toBe(0);
    mockConfirm = true;
    await fireEvent.press(r.getByTestId('staff-bot-unlink'));
    await waitFor(() => expect(mock.history.delete.length).toBe(1));
    await r.unmount();
  });
});
