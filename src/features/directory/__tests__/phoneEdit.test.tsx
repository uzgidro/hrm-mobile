import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { EMPLOYEE_PHONES, ORGANIZATION_BRANCHES, PHONE_DIRECTORY } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { maskInternalPhone, phonePatch } from '../utils';
import { PhoneEditSheet } from '../components/PhoneEditSheet';
import PhoneDirectoryScreen from '../screens/PhoneDirectoryScreen';

const mock = new MockAdapter(apiClient);
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
});
afterEach(() => {
  mock.reset();
  mock.resetHistory();
});

describe('phonePatch', () => {
  const before = { phone_number: '944113196', internal_phone_number: '573' };
  it('sends only what changed, a cleared field as null', () => {
    expect(phonePatch(before, '944113196', '573')).toEqual({});
    expect(phonePatch(before, '+998901234567', '573')).toEqual({ phone_number: '+998901234567' });
    expect(phonePatch(before, '+998', '')).toEqual({ phone_number: null, internal_phone_number: null });
    expect(phonePatch({}, '', '')).toEqual({});
  });
  it('internal number: digits, six at most', () => {
    expect(maskInternalPhone('12a-345678')).toBe('123456');
  });
});

describe('PhoneEditSheet', () => {
  const entry = { id: 5, legal_name: 'Aliyev Vali', phone_number: '+998901234567', internal_phone_number: '10' };

  it('PATCHes the masked values', async () => {
    mock.onPatch(EMPLOYEE_PHONES(5)).reply(200, entry);
    const onClose = jest.fn();
    await renderWithProviders(<PhoneEditSheet entry={entry} onClose={onClose} />);
    await fireEvent.changeText(screen.getByTestId('edit-phone-personal'), '+998 93 111-22-33');
    await fireEvent.changeText(screen.getByTestId('edit-phone-internal'), '57x3');
    await fireEvent.press(screen.getByTestId('edit-phone-save'));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mock.history.patch[0].url).toBe('employees/5/phones');
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({
      phone_number: '+998931112233',
      internal_phone_number: '573',
    });
  });

  it('shows the server’s refusal', async () => {
    mock.onPatch(EMPLOYEE_PHONES(5)).reply(403, { detail: 'Huquqingiz yo‘q' });
    await renderWithProviders(<PhoneEditSheet entry={entry} onClose={() => {}} />);
    await fireEvent.changeText(screen.getByTestId('edit-phone-internal'), '11');
    await fireEvent.press(screen.getByTestId('edit-phone-save'));
    expect(await screen.findByText('Huquqingiz yo‘q')).toBeTruthy();
  });
});

describe('PhoneDirectoryScreen pencil', () => {
  it('only on rows the server marks can_edit', async () => {
    useAuthStore.setState({ user: { type: 'employee', employee: { id: 99 } } as never, isAuthenticated: true } as never);
    mock.onGet(ORGANIZATION_BRANCHES).reply(200, [{ id: 1, name: '"O\'zbekgidroenergo" AJ' }]);
    mock.onGet(PHONE_DIRECTORY).reply(200, [
      { id: 1, legal_name: 'Mumkin Odam', branch_id: 1, can_edit: true },
      { id: 2, legal_name: 'Yopiq Odam', branch_id: 1, can_edit: false },
    ]);
    await renderWithProviders(<PhoneDirectoryScreen />);
    await fireEvent.press(await screen.findByTestId('phone-edit-1'));
    expect(screen.queryByTestId('phone-edit-2')).toBeNull();
    expect(screen.getByTestId('edit-phone-save')).toBeTruthy();
  });
});
