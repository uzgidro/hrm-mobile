import React from 'react';
import { Clipboard } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor, act } from '@/test/renderWithProviders';
import {
  EMPLOYEE_PASSWORD_EMAIL_STATUS,
  EMPLOYEE_SET_PASSWORD,
  EMPLOYEE_SYNC_TURNSTILE,
  EMPLOYEES_TURNSTILE_UNSYNCED,
} from '@/api/urls';
import i18n from '@/i18n';
import { confirm } from '@/lib/confirm';
import { useLockStore } from '@/store/lockStore';
import { canCrudEmployees } from '@/utils/roles';
import { issuePassword, syncTurnstile } from '../api/accounts';
import { mailLine } from '../utils/passwordMail';
import { AccountActions } from '../components/AccountActions';
import { TurnstileUnsyncedSheet } from '../components/TurnstileUnsyncedSheet';

jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));

const mock = new MockAdapter(apiClient);
const issued = { password: 'Ab1!cdef', email: 'vali@uz.uz', queued: true, task_id: 'task-12345678' };

beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  (confirm as jest.Mock).mockClear();
});
afterEach(() => {
  mock.reset();
  mock.resetHistory();
});

describe('canCrudEmployees — backend _can_crud_employees', () => {
  const role = (r: string) => ({ type: 'employee', employee: { is_multi_org_user: true, multi_org_employee_role: r } });
  it('HR and the site master-admin only', () => {
    expect(canCrudEmployees(role('hr') as never)).toBe(true);
    expect(canCrudEmployees({ type: 'master-admin' } as never)).toBe(true);
    expect(canCrudEmployees(role('ministr') as never)).toBe(false);
    expect(canCrudEmployees({ type: 'admin' } as never)).toBe(false);
    expect(canCrudEmployees({ type: 'employee', employee: {} } as never)).toBe(false);
  });
});

describe('requests', () => {
  it('set-password: empty body, or the current password for one’s own', async () => {
    mock.onPost(EMPLOYEE_SET_PASSWORD(7)).reply(200, issued);
    await expect(issuePassword(7)).resolves.toEqual(issued);
    await issuePassword(7, 'old');
    expect(mock.history.post.map((r) => JSON.parse(r.data))).toEqual([{}, { current_password: 'old' }]);
  });

  it('sync-turnstile posts to the person', async () => {
    mock.onPost(EMPLOYEE_SYNC_TURNSTILE(7)).reply(200, { detail: 'ok' });
    await syncTurnstile(7);
    expect(mock.history.post[0].url).toBe('employees/7/sync-turnstile');
  });

  it('mail line follows the queue and the real status', () => {
    expect(mailLine({ email: null, task_id: null }, undefined, false).key).toBe('noEmail');
    expect(mailLine({ email: 'a@b', task_id: null }, undefined, false).key).toBe('notQueued');
    expect(mailLine(issued, 'pending', false).key).toBe('sending');
    expect(mailLine(issued, 'pending', true).key).toBe('unknown');
    expect(mailLine(issued, 'sent', true).key).toBe('sent');
    expect(mailLine(issued, 'failed', false).key).toBe('failed');
    expect(mailLine(issued, 'superseded', false).key).toBe('superseded');
  });
});

const render = (isSelf = false) =>
  renderWithProviders(<AccountActions employeeId={7} name="Aliyev Vali" email="vali@uz.uz" isSelf={isSelf} />);

describe('password sheet', () => {
  it('asks by name, shows the password once, copies it and reports the mail', async () => {
    const copy = jest.spyOn(Clipboard, 'setString').mockImplementation(() => {});
    mock.onPost(EMPLOYEE_SET_PASSWORD(7)).reply(200, issued);
    mock.onGet(EMPLOYEE_PASSWORD_EMAIL_STATUS(7)).reply(200, { status: 'sent' });
    await render();

    await fireEvent.press(screen.getByTestId('issue-password'));
    expect(screen.getByText(i18n.t('employees.account.passwordQuestion', { name: 'Aliyev Vali' }))).toBeTruthy();
    expect(mock.history.post).toEqual([]);
    await fireEvent.press(screen.getByTestId('password-confirm'));

    expect(await screen.findByText('Ab1!cdef')).toBeTruthy();
    expect(await screen.findByText(i18n.t('employees.account.mail.sent', { email: 'vali@uz.uz' }))).toBeTruthy();
    expect(mock.history.get[0].params).toEqual({ task_id: 'task-12345678' });
    await fireEvent.press(screen.getByTestId('password-copy'));
    expect(copy).toHaveBeenCalledWith('Ab1!cdef');

    // Hidden under the app lock, back after it.
    await act(async () => useLockStore.setState({ status: 'locked' }));
    expect(screen.queryByText('Ab1!cdef')).toBeNull();
    await act(async () => useLockStore.setState({ status: 'unlocked' }));
    expect(screen.getByText('Ab1!cdef')).toBeTruthy();

    // Closing drops it; opening again starts from the question.
    await fireEvent.press(screen.getByTestId('password-done'));
    expect(screen.queryByText('Ab1!cdef')).toBeNull();
    await fireEvent.press(screen.getByTestId('issue-password'));
    expect(screen.getByTestId('password-confirm')).toBeTruthy();
    expect(screen.queryByText('Ab1!cdef')).toBeNull();
    copy.mockRestore();
  });

  it('one’s own password needs the current one; a refusal stays in the sheet', async () => {
    mock.onPost(EMPLOYEE_SET_PASSWORD(7)).reply(403, { detail: 'Joriy parol noto‘g‘ri' });
    await render(true);
    await fireEvent.press(screen.getByTestId('issue-password'));
    await fireEvent.press(screen.getByTestId('password-confirm'));
    expect(mock.history.post).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('current-password'), 'xyz');
    await fireEvent.press(screen.getByTestId('password-confirm'));
    expect(await screen.findByText('Joriy parol noto‘g‘ri')).toBeTruthy();
    expect(screen.queryByTestId('issued-password')).toBeNull();
  });
});

describe('turnstile', () => {
  it('asks by name before sending; no answer, no request', async () => {
    mock.onPost(EMPLOYEE_SYNC_TURNSTILE(7)).reply(200, {});
    await render();
    (confirm as jest.Mock).mockResolvedValueOnce(false);
    await fireEvent.press(screen.getByTestId('sync-turnstile'));
    expect((confirm as jest.Mock).mock.calls[0][0].message).toContain('Aliyev Vali');
    expect(mock.history.post).toEqual([]);
    await fireEvent.press(screen.getByTestId('sync-turnstile'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
  });

  it('unsynced list: branch param, one-person send, no button without a PINFL', async () => {
    mock.onGet(EMPLOYEES_TURNSTILE_UNSYNCED).reply(200, {
      total: 2,
      items: [
        { id: 3, legal_name: 'Karimov Aziz', department: 'IT', has_pinfl: true },
        { id: 4, legal_name: 'Toshev Bek', department: null, has_pinfl: false },
      ],
    });
    mock.onPost(EMPLOYEE_SYNC_TURNSTILE(3)).reply(200, {});
    await renderWithProviders(<TurnstileUnsyncedSheet branchId={5} onClose={() => {}} />);
    expect(await screen.findByText('Karimov Aziz')).toBeTruthy();
    expect(mock.history.get[0].params).toEqual({ organization_branch_id: 5 });
    expect(screen.queryByTestId('unsynced-send-4')).toBeNull();
    await fireEvent.press(screen.getByTestId('unsynced-send-3'));
    await waitFor(() => expect(mock.history.post[0]?.url).toBe('employees/3/sync-turnstile'));
    expect((confirm as jest.Mock).mock.calls[0][0].message).toContain('Karimov Aziz');
  });

  it('unsynced list: load error offers a retry', async () => {
    mock.onGet(EMPLOYEES_TURNSTILE_UNSYNCED).reply(403, { detail: 'Ruxsat yo‘q' });
    await renderWithProviders(<TurnstileUnsyncedSheet branchId={undefined} onClose={() => {}} />);
    expect(await screen.findByText(i18n.t('common.retry'))).toBeTruthy();
  });
});
