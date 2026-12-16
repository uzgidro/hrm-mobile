// Organization fields: pick from the directory, or add a new one without leaving the form.
import React, { useState } from 'react';
import MockAdapter from 'axios-mock-adapter';
import { Text } from 'react-native';
import { apiClient } from '@/api/client';
import { SANATORIUM_ORGANIZATION, SANATORIUM_ORGANIZATIONS } from '@/api/urls';
import i18n from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import { OrgIdField, OrgNameField } from '../components/OrgFields';

const org = (id: number, name: string, p = {}) => ({ id, name, tin: null, address: null, bank_name: null, bank_account: null, bank_mfo: null, contact_person: null, contact_phone: null, contract_no: null, contract_date: null, note: null, is_active: true, price_per_day: '100000.00', price_per_day_treatment: null, ...p });

function Name({ start = '' }: { start?: string }) {
  const [v, setV] = useState(start);
  return (<><OrgNameField label="Tashkilot" value={v} onChange={setV} testID="org" /><Text testID="value">{v || '-'}</Text></>);
}
function Id() {
  const [v, setV] = useState<number | null>(null);
  return (<><OrgIdField label="Buyurtmachi" value={v} noneLabel="Tashkilotsiz" onChange={setV} testID="org" /><Text testID="value">{String(v)}</Text></>);
}

describe('organization fields', () => {
  const mock = new MockAdapter(apiClient);
  let rows: ReturnType<typeof org>[];
  const role = (roles: string[]) => useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 1 }, sanatorium_roles: roles } as never, isAuthenticated: true } as never);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    role(['registrar']);
    rows = [org(1, 'Farhod GES'), org(2, 'Uzgidro')];
    mock.onGet('sanatorium/me').reply(200, { features: { documents: true } });
    mock.onGet(SANATORIUM_ORGANIZATIONS).reply(() => [200, rows]);
  });
  afterEach(() => mock.reset());
  const type = async (text: string) => {
    fireEvent.press(await screen.findByTestId('org'));
    await screen.findByText('Uzgidro');
    fireEvent.changeText(screen.getByPlaceholderText(i18n.t('common.search')), text);
  };

  it('picks a saved name', async () => {
    await renderWithProviders(<Name />);
    fireEvent.press(await screen.findByTestId('org'));
    fireEvent.press(await screen.findByText('Farhod GES'));
    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('Farhod GES'));
  });

  it('adds a new one from the list: only the name is sent and the saved name is chosen', async () => {
    mock.onPost(SANATORIUM_ORGANIZATIONS).reply((c) => { const o = org(9, JSON.parse(c.data).name); rows = [...rows, o]; return [200, o]; });
    await renderWithProviders(<Name />);
    await type('Yangi korxona');
    fireEvent.press(await screen.findByTestId('picker-create'));
    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('Yangi korxona'));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ name: 'Yangi korxona' });
    expect(screen.queryByTestId('picker-create')).toBeNull();
    expect(screen.getByTestId('org-note')).toBeTruthy();
  });

  it('does not offer to add a name that is there in another script', async () => {
    await renderWithProviders(<Name />);
    await type('Узгидро');
    expect(screen.getByText('Uzgidro')).toBeTruthy();
    expect(screen.queryByTestId('picker-create')).toBeNull();
  });

  it('picks the company the server already knows instead of writing it twice', async () => {
    mock.onPost(SANATORIUM_ORGANIZATIONS).reply(409, { detail: { code: 'duplicate_organization', params: { by: 'name', organization: { id: 2, name: 'Uzgidro', tin: null, is_active: true } } } });
    await renderWithProviders(<Id />);
    await type('Uzgidro AJ');
    fireEvent.press(await screen.findByTestId('picker-create'));
    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('2'));
    expect(mock.history.put).toHaveLength(0);
  });

  it('switches on a company that was switched off and keeps its data', async () => {
    const off = org(5, 'Eski', { is_active: false, tin: '123456789' });
    mock.onPost(SANATORIUM_ORGANIZATIONS).reply(409, { detail: { code: 'duplicate_organization', params: { by: 'name', organization: { id: 5, name: 'Eski', tin: null, is_active: false } } } });
    mock.onPut(SANATORIUM_ORGANIZATION(5)).reply((c) => [200, { ...off, ...JSON.parse(c.data), id: 5 }]);
    await renderWithProviders(<Id />);
    await type('Eski MChJ');
    rows = [...rows, off];
    fireEvent.press(await screen.findByTestId('picker-create'));
    await waitFor(() => expect(screen.getByTestId('value')).toHaveTextContent('5'));
    const body = JSON.parse(mock.history.put[0]!.data);
    expect(body).toMatchObject({ name: 'Eski', tin: '123456789', price_per_day: '100000.00', is_active: true, force: true });
    expect(body.id).toBeUndefined(); // the strict body refuses unknown fields
  });

  it('keeps the list open and says why when the server refuses', async () => {
    mock.onPost(SANATORIUM_ORGANIZATIONS).reply(500, {});
    await renderWithProviders(<Name />);
    await type('Yangi korxona');
    fireEvent.press(await screen.findByTestId('picker-create'));
    expect(await screen.findByTestId('picker-create-error')).toBeTruthy();
    expect(screen.getByTestId('value')).toHaveTextContent('-');
  });

  it('a hand-written name stays and is added with one press', async () => {
    mock.onPost(SANATORIUM_ORGANIZATIONS).reply((c) => { const o = org(9, JSON.parse(c.data).name); rows = [...rows, o]; return [200, o]; });
    await renderWithProviders(<Name start="Qo'lda yozilgan" />);
    fireEvent.press(await screen.findByTestId('org-remember'));
    await waitFor(() => expect(screen.queryByTestId('org-remember')).toBeNull());
    expect(screen.getByTestId('value')).toHaveTextContent("Qo'lda yozilgan");
  });

  it('is a plain text field while the section is off', async () => {
    mock.onGet('sanatorium/me').reply(200, { features: { documents: false } });
    await renderWithProviders(<Name />);
    await waitFor(() => { fireEvent.changeText(screen.getByTestId('org'), 'Matn'); expect(screen.getByTestId('value')).toHaveTextContent('Matn'); });
    expect(mock.history.post).toHaveLength(0);
  });
});
