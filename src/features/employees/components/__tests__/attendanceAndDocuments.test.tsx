import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import * as DocumentPicker from 'expo-document-picker';
import { apiClient } from '@/api/client';
import { ATTENDANCE_LOCKS, EMPLOYEE_DOCUMENTS, MANUAL_ATTENDANCE, MANUAL_ATTENDANCE_META } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { DocumentsCard } from '../DocumentsCard';
import { ManualAttendanceButton } from '../ManualAttendanceButton';
import { ManualAttendanceSheet } from '../ManualAttendanceSheet';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));

const setUser = (u: Record<string, unknown>) =>
  useAuthStore.setState({ user: u as never, isAuthenticated: true } as never);
const master = { id: 1, type: 'master-admin', employee: null };
const worker = { id: 3, type: 'employee', employee: { id: 7 } };

const mock = new MockAdapter(apiClient);
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  mock.onGet(MANUAL_ATTENDANCE_META).reply(200, { day_types: [{ value: 'present', label: 'Keldi' }, { value: 'sick', label: 'Kasal' }] });
  mock.onGet(MANUAL_ATTENDANCE).reply(200, []);
});
afterEach(() => mock.reset());

const sheet = () => (
  <ManualAttendanceSheet employeeId={7} branchId={5} initialDate="2026-12-01" onClose={() => {}} />
);

describe('ManualAttendanceSheet', () => {
  it('posts the day with the default times', async () => {
    setUser(master);
    mock.onGet(ATTENDANCE_LOCKS).reply(200, []);
    mock.onPost(MANUAL_ATTENDANCE).reply(200, { id: 1 });
    await renderWithProviders(sheet());
    await screen.findByText('Keldi');
    await fireEvent.press(screen.getByTestId('manual-save'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({
      employee_id: 7, work_date: '2026-12-01', day_type: 'present', check_in: '09:00', check_out: '18:00', comment: null,
    });
  });

  it('shows the server’s refusal inline', async () => {
    setUser(master);
    mock.onGet(ATTENDANCE_LOCKS).reply(200, []);
    mock.onPost(MANUAL_ATTENDANCE).reply(409, { code: 'attendance_period_locked' });
    await renderWithProviders(sheet());
    await screen.findByText('Keldi');
    await fireEvent.press(screen.getByTestId('manual-save'));
    expect(await screen.findByText(i18n.t('errors.attendance_period_locked'))).toBeTruthy();
  });

  it('a closed period blocks saving', async () => {
    setUser(master);
    mock.onGet(ATTENDANCE_LOCKS).reply(200, [{ id: 1, period_start: '2026-12-01', period_end: '2026-12-15' }]);
    await renderWithProviders(sheet());
    await screen.findByTestId('manual-locked');
    await fireEvent.press(screen.getByTestId('manual-save'));
    expect(mock.history.post).toHaveLength(0);
  });

  it('the button is absent for a plain employee', async () => {
    setUser(worker);
    await renderWithProviders(<ManualAttendanceButton employee={{ id: 7 } as never} />);
    expect(screen.queryByTestId('manual-attendance-open')).toBeNull();
  });
});

describe('DocumentsCard', () => {
  const pickFile = (size: number) =>
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///d.pdf', name: 'd.pdf', mimeType: 'application/pdf', size }],
    });

  it('own card without the HR role: list only', async () => {
    setUser(worker);
    mock.onGet(EMPLOYEE_DOCUMENTS(7)).reply(200, [{ id: 4, kind: 'diploma', title: 'Diplom.pdf', url: 'https://x/d.pdf' }]);
    await renderWithProviders(<DocumentsCard employee={{ id: 7 } as never} />);
    expect(await screen.findByText('Diplom.pdf')).toBeTruthy();
    expect(screen.getByTestId('document-open-4')).toBeTruthy();
    expect(screen.queryByTestId('document-add')).toBeNull();
  });

  it('a stranger sees nothing and asks nothing', async () => {
    setUser(worker);
    await renderWithProviders(<DocumentsCard employee={{ id: 8 } as never} />);
    expect(screen.queryByTestId('documents-card')).toBeNull();
    expect(mock.history.get).toHaveLength(0);
  });

  it('uploads a picked file and refuses one over 20 MB before sending', async () => {
    setUser(master);
    mock.onGet(EMPLOYEE_DOCUMENTS(7)).reply(200, []);
    mock.onPost(EMPLOYEE_DOCUMENTS(7)).reply(201, { id: 9 });
    await renderWithProviders(<DocumentsCard employee={{ id: 7 } as never} />);
    await screen.findByText(i18n.t('employees.documents.empty'));
    await fireEvent.press(screen.getByTestId('document-add'));

    pickFile(21 * 1024 * 1024);
    await fireEvent.press(screen.getByTestId('document-file'));
    expect(await screen.findByText(i18n.t('errors.file_too_large'))).toBeTruthy();
    expect(mock.history.post).toHaveLength(0);

    pickFile(1000);
    await fireEvent.press(screen.getByTestId('document-file'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
  });
});
