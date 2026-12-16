// Excel import sheet, bulk edit sheet and row selection of the sanatorium lists.
import React, { useEffect } from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { SANATORIUM_GUESTS } from '@/api/urls';
import { downloadAndSave } from '@/lib/saveFile';
import GuestsScreen from '../../screens/GuestsScreen';
import { BulkToolbar } from '../BulkToolbar';
import { ImportSheet } from '../ImportSheet';
import { isLostAnswer, isStillRunning } from '../api';
import { sanKeys } from '../../api/queries';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSelection } from '../useSelection';
import { GridEditor } from '../GridEditor';
import { buildPatches, fillDown, maskNumber, type GridField, type GridRow } from '../grid';
import { answerConfirm, getConfirm } from '@/lib/confirm';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), canGoBack: () => true } }));
jest.mock('@/lib/saveFile', () => ({ ...jest.requireActual('@/lib/saveFile'), downloadAndSave: jest.fn(() => Promise.resolve('saved')) }));
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(() => Promise.resolve({ canceled: false, assets: [{ uri: 'file:///x.xlsx', name: 'x.xlsx', mimeType: 'application/octet-stream' }] })),
}));

const setUser = (roles: string[]) =>
  useAuthStore.setState({ user: { id: 1, type: 'employee', employee: { id: 1 }, sanatorium_roles: roles } as never, isAuthenticated: true } as never);

const mock = new MockAdapter(apiClient);
beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
  mockPush.mockClear();
  (downloadAndSave as jest.Mock).mockClear();
});
afterEach(() => mock.reset());

const FIELDS: GridField[] = [
  { key: 'number', label: 'N', type: 'text', width: 100 },
  { key: 'capacity', label: 'C', type: 'number', width: 100, fillable: true, mask: maskNumber },
  { key: 'type', label: 'T', type: 'select', width: 100, options: [], also: (v) => ({ flag: v === 'a' ? '1' : '0' }) },
  { key: 'flag', label: 'F', type: 'bool', width: 100 },
  { key: 'doctor_id', label: 'D', type: 'select', width: 100, numeric: true },
];
const R1: GridRow = { id: 1, title: 'A-1', number: '101', capacity: 2, type: 'a', flag: true, doctor_id: 7 };
const R2: GridRow = { id: 2, title: 'A-2', number: '102', capacity: 3, type: 'b', flag: false, doctor_id: null };

describe('grid logic', () => {
  it('sends only the changed cells, in the wire format', () => {
    const { patches, bad } = buildPatches([R1, R2], FIELDS, { 1: { number: ' 103 ', capacity: '2', doctor_id: '' }, 2: { capacity: '4', doctor_id: '9', flag: '1' } });
    // a cell set back to what it was is not sent
    expect(patches).toEqual({ 1: { number: '103', doctor_id: null }, 2: { capacity: 4, doctor_id: 9, flag: true } });
    expect(bad).toEqual([]);
  });
  it('the first row goes to all; a row that has the value keeps the cell that follows it', () => {
    const type = FIELDS[2]!;
    const same: GridRow = { ...R2, id: 3, type: 'a', flag: false };
    expect(fillDown({}, [R1, R2, same], type)).toEqual({ 2: { type: 'a', flag: '1' } });
  });
  it('a number takes a comma, one point and a leading minus; an unfinished one is named', () => {
    expect(['150000,5', '1.2.3', '-5', '5-', 'a12'].map(maskNumber)).toEqual(['150000.5', '1.23', '-5', '5', '12']);
    expect(buildPatches([R1], FIELDS, { 1: { capacity: '-' } }).bad).toEqual([{ id: 1, key: 'capacity' }]);
  });
});

const ROOM = (id: number, number: string, price: string) => ({
  id, title: `A, ${number}`, number, building: 'A', floor: 1, room_type: null, capacity: 2, price_per_day: price, price_per_day_treatment: null,
  price_mode: 'per_bed', is_active: true, out_of_service: false, out_of_service_note: null, description: null,
});

describe('GridEditor', () => {
  const rooms = { rows: [ROOM(1, '101', '100000'), ROOM(2, '102', '90000')], names: {} };
  beforeEach(() => {
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    mock.onGet().reply(200, []);
  });

  it('a cell is edited in place, the arrow copies it to all rows, only changed cells are saved', async () => {
    mock.onPost('sanatorium/bulk/rooms/rows').reply(200, { total: 2, succeeded: 2, failed: 0, results: [1, 2].map((id) => ({ id, title: '', ok: true, message: null, changes: [] })) });
    const onSaved = jest.fn();
    await renderWithProviders(<GridEditor entity="rooms" data={rooms} onClose={jest.fn()} onSaved={onSaved} />);
    await fireEvent.press(screen.getByTestId('grid-save'));
    expect(mock.history.post).toHaveLength(0);

    await fireEvent.press(screen.getByTestId('cell-1-price_per_day'));
    await fireEvent.changeText(screen.getByTestId('cell-1-price_per_day-input'), '120000');
    await fireEvent.press(screen.getByTestId('grid-fill-price_per_day'));
    await fireEvent.press(screen.getByTestId('cell-2-out_of_service'));
    expect(screen.getByTestId('grid-status')).toHaveTextContent(/2/);
    // what belongs to one row has no «to all» button
    expect(screen.queryByTestId('grid-fill-number')).toBeNull();
    await fireEvent.press(screen.getByTestId('grid-save'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ rows: [{ id: 1, changes: { price_per_day: 120000 } }, { id: 2, changes: { price_per_day: 120000, out_of_service: true } }] });
    expect(mock.history.post[0]!.params).toEqual({ lang: 'uz' });
  });

  it('a refused row shows its reason and keeps what was typed', async () => {
    mock.onPost('sanatorium/bulk/rooms/rows').reply(200, { total: 1, succeeded: 0, failed: 1, results: [{ id: 2, title: '', ok: false, message: 'Bu raqam band', changes: [] }] });
    const onSaved = jest.fn();
    await renderWithProviders(<GridEditor entity="rooms" data={rooms} onClose={jest.fn()} onSaved={onSaved} />);
    await fireEvent.press(screen.getByTestId('cell-2-number'));
    await fireEvent.changeText(screen.getByTestId('cell-2-number-input'), '101');
    await fireEvent(screen.getByTestId('cell-2-number-input'), 'blur');
    await fireEvent.press(screen.getByTestId('grid-save'));
    expect(await screen.findByTestId('grid-error-2')).toHaveTextContent('Bu raqam band');
    expect(screen.getByTestId('cell-2-number')).toHaveTextContent('101');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('the guest type brings «with treatment», which can be set back', async () => {
    const data = { rows: [{ id: 5, title: 'X', guest: 'Aliyev', room: '101', planned_from: '2027-02-01', planned_to: '2027-02-08', guest_type: 'rest', with_treatment: false, doctor_staff_id: 3, nurse_staff_id: null, organization_id: null, package_id: null, diet_id: null, note: null }], names: { doctor_staff_id: { '3': 'Ketgan Shifokor' } } };
    mock.onPost('sanatorium/bulk/bookings/rows').reply(200, OK([5]));
    await renderWithProviders(<GridEditor entity="bookings" data={data} onClose={jest.fn()} onSaved={jest.fn()} />);
    // a doctor who is in no list any more keeps the name
    expect(await screen.findByText('Ketgan Shifokor')).toBeTruthy();
    expect(screen.getByTestId('cell-5-planned_from')).toHaveTextContent('01.02.2027');
    await fireEvent.press(screen.getByTestId('cell-5-guest_type'));
    await fireEvent.press(await screen.findByText(i18n.t('sanatorium.guestType.treatment')));
    await fireEvent.press(screen.getByTestId('grid-save'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ rows: [{ id: 5, changes: { guest_type: 'treatment', with_treatment: true } }] });
  });

  it('an unfinished birth date keeps Save off and is named', async () => {
    const data = { rows: [{ id: 8, title: 'X', full_name: 'Aliyev', birth_date: '1985-03-14', gender: 'm', document_type: 'passport_uz', passport: null, phone: null, organization_name: null, address: null, note: null }], names: {} };
    mock.onPost('sanatorium/bulk/guests/rows').reply(200, OK([8]));
    await renderWithProviders(<GridEditor entity="guests" data={data} onClose={jest.fn()} onSaved={jest.fn()} />);
    expect(screen.getByTestId('cell-8-birth_date')).toHaveTextContent('14.03.1985');
    await fireEvent.press(screen.getByTestId('cell-8-birth_date'));
    await fireEvent.changeText(screen.getByTestId('cell-8-birth_date-input'), '15.03');
    await fireEvent.press(screen.getByTestId('grid-save'));
    expect(mock.history.post).toHaveLength(0);
    expect(screen.getByTestId('grid-status')).toHaveTextContent(new RegExp(i18n.t('sanatorium.birthDate')));
    await fireEvent.changeText(screen.getByTestId('cell-8-birth_date-input'), '15.03.1985');
    await fireEvent.press(screen.getByTestId('grid-save'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data).rows[0].changes).toEqual({ birth_date: '1985-03-15' });
  });

  it('closing with unsaved cells asks first', async () => {
    const onClose = jest.fn();
    await renderWithProviders(<GridEditor entity="rooms" data={rooms} onClose={onClose} onSaved={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('cell-1-is_active'));
    await fireEvent.press(screen.getByTestId('grid-close'));
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => answerConfirm(true, getConfirm()?.id));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });
});

const PREVIEW = {
  total: 3, new: 1, update: 1, unchanged: 0, exists: 0, with_errors: 1, ignored_columns: ['Foo'], file_hash: 'abc', columns: [],
  rows: [
    { row: 2, status: 'new', title: 'A-1', values: {}, changes: [], errors: [] },
    { row: 3, status: 'update', title: 'A-2', values: {}, changes: [{ key: 'capacity', label: 'Sig\'im', old: '2', new: '3' }], errors: [] },
    { row: 4, status: 'error', title: 'A-3', values: {}, changes: [], errors: [{ key: null, message: 'Raqam kerak' }] },
  ],
};

describe('ImportSheet', () => {
  it('previews, filters errors, then commits with the file hash', async () => {
    mock.onPost('sanatorium/excel/rooms/preview').reply(200, PREVIEW);
    mock.onPost('sanatorium/excel/rooms/commit').reply(200, { created: 1, updated: 1, skipped: 0, failed: [{ row: 4, title: 'A-3', message: 'Raqam kerak' }] });
    await renderWithProviders(<ImportSheet entity="rooms" onClose={jest.fn()} />);
    expect(screen.getByTestId('bulk-import-reason')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-import-pick'));
    expect(await screen.findByTestId('bulk-import-counts')).toBeTruthy();
    expect(screen.getByTestId('bulk-import-row-3')).toBeTruthy();
    expect(screen.getByText(/Sig'im: 2 → 3/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-import-only-errors'));
    expect(screen.queryByTestId('bulk-import-row-3')).toBeNull();
    expect(screen.getByTestId('bulk-import-row-4')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-import-confirm'));
    expect(await screen.findByTestId('bulk-import-result')).toBeTruthy();
    const commit = mock.history.post.find((r) => r.url!.endsWith('/commit'))!;
    expect(commit.params).toEqual({ lang: 'uz' });
  });

  it('keeps save off with a reason when no row can be written', async () => {
    mock.onPost('sanatorium/excel/rooms/preview').reply(200, { ...PREVIEW, new: 0, update: 0, rows: [PREVIEW.rows[2]] });
    await renderWithProviders(<ImportSheet entity="rooms" onClose={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('bulk-import-pick'));
    expect(await screen.findByTestId('bulk-import-counts')).toBeTruthy();
    expect(screen.getByTestId('bulk-import-reason')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-import-confirm'));
    expect(mock.history.post.filter((r) => r.url!.endsWith('/commit'))).toHaveLength(0);
  });
});

describe('selection on the guests list', () => {
  const guests = { items: [{ id: 7, full_name: 'Karim Aliyev', phone: '+998901234567', age: 40, organization_name: 'Org' }], total: 1, page: 1, size: 30 };
  beforeEach(() => {
    mock.onGet(SANATORIUM_GUESTS).reply(200, guests);
  });

  it('old server (404): no Excel or select buttons', async () => {
    mock.onGet('sanatorium/excel').reply(404);
    setUser(['registrar']);
    await renderWithProviders(<GuestsScreen />);
    expect(await screen.findByText('Karim Aliyev')).toBeTruthy();
    await waitFor(() => expect(mock.history.get.some((r) => r.url === 'sanatorium/excel')).toBe(true));
    expect(screen.queryByTestId('excel-open')).toBeNull();
    expect(screen.queryByTestId('bulk-select')).toBeNull();
  });

  it('new server: a plain tap opens the guest, selection mode toggles instead, edit stays off until a row is picked', async () => {
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['registrar']);
    await renderWithProviders(<GuestsScreen />);
    await fireEvent.press(await screen.findByText('Karim Aliyev'));
    expect(mockPush).toHaveBeenCalledTimes(1);

    await fireEvent.press(await screen.findByTestId('bulk-select'));
    expect(screen.getByTestId('bulk-edit-reason')).toBeTruthy();
    await fireEvent.press(screen.getByText('Karim Aliyev'));
    expect(mockPush).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId('bulk-count')).toHaveTextContent(/Tanlandi: 1/));
    expect(screen.queryByTestId('bulk-edit-reason')).toBeNull();
  });

  it('room keeper sees no Excel tools', async () => {
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['room_keeper']);
    await renderWithProviders(<GuestsScreen />);
    expect(screen.queryByTestId('excel-open')).toBeNull();
  });

  it('export uses the lang and the screen filter', async () => {
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['registrar']);
    await renderWithProviders(<GuestsScreen />);
    await fireEvent.press(await screen.findByTestId('excel-open'));
    await fireEvent.press(await screen.findByTestId('excel-export'));
    await waitFor(() => expect(downloadAndSave).toHaveBeenCalled());
    const req = (downloadAndSave as jest.Mock).mock.calls[0]![0];
    expect(req.url).toBe('sanatorium/excel/guests/export');
    expect(req.params.lang).toBe('uz');
  });
});

describe('export of a client-filtered list', () => {
  const Bar = ({ ids }: { ids: number[] | null }) => <BulkToolbar entity="services" filter={{ include_inactive: true }} exportIds={ids} />;
  beforeEach(() => mock.onGet('sanatorium/excel').reply(200, { entities: [] }));

  it('sends the ids left by the filter', async () => {
    setUser(['registrar']);
    await renderWithProviders(<Bar ids={[3, 5]} />);
    await fireEvent.press(await screen.findByTestId('excel-open'));
    await fireEvent.press(await screen.findByTestId('excel-export'));
    await waitFor(() => expect(downloadAndSave).toHaveBeenCalled());
    expect((downloadAndSave as jest.Mock).mock.calls[0]![0].params.ids).toBe('3,5');
  });

  it('does not call the export when the filter leaves nothing', async () => {
    setUser(['registrar']);
    await renderWithProviders(<Bar ids={[]} />);
    await fireEvent.press(await screen.findByTestId('excel-open'));
    await fireEvent.press(await screen.findByTestId('excel-export'));
    expect(downloadAndSave).not.toHaveBeenCalled();
  });
});

const OK = (ids: number[]) => ({ total: ids.length, succeeded: ids.length, failed: 0, results: ids.map((id) => ({ id, title: `D${id}`, ok: true, message: null, changes: [] })) });

describe('fix round', () => {
  it('the picked rows are dropped when the filter key changes', async () => {
    const Probe = ({ k }: { k: string }) => {
      const sel = useSelection(k);
      return <BulkToolbar entity="seasons" sel={sel} allIds={[1, 2]} />;
    };
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['registrar']);
    const r = await renderWithProviders(<Probe k="a" />);
    await fireEvent.press(await screen.findByTestId('bulk-select'));
    await fireEvent.press(screen.getByTestId('bulk-all'));
    expect(screen.getByTestId('bulk-count')).toHaveTextContent(/2/);
    r.rerender(<Probe k="b" />);
    await waitFor(() => expect(screen.getByTestId('bulk-count')).toHaveTextContent(/0/));
  });

  it('the old-server probe is one GET on /sanatorium/excel', async () => {
    mock.onGet('sanatorium/excel').reply(404);
    setUser(['registrar']);
    await renderWithProviders(<BulkToolbar entity="rooms" />);
    await waitFor(() => expect(mock.history.get.filter((r) => r.url === 'sanatorium/excel')).toHaveLength(1));
    expect(screen.queryByTestId('excel-open')).toBeNull();
  });
});

describe('error kinds and the probe after a refresh', () => {
  it('a list refresh does not ask the probe again', async () => {
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['registrar']);
    const clients: QueryClient[] = [];
    const Spy = () => {
      const client = useQueryClient();
      useEffect(() => void clients.push(client), [client]);
      return null;
    };
    await renderWithProviders(<><Spy /><BulkToolbar entity="rooms" /></>);
    expect(await screen.findByTestId('excel-open')).toBeTruthy();
    await act(async () => {
      await clients[0]!.invalidateQueries({ queryKey: sanKeys.all });
    });
    expect(mock.history.get.filter((r) => r.url === 'sanatorium/excel')).toHaveLength(1);
  });

  it('503 with a code is a refusal, a bare 5xx or no answer leaves the result unknown', () => {
    const err = (status: number, code?: string) => ({ response: { status, data: { detail: code ? { code } : 'x' } } });
    expect(isLostAnswer(err(503, 'redis_down'))).toBe(false);
    expect(isLostAnswer(err(503))).toBe(true);
    expect(isLostAnswer(err(502))).toBe(true);
    expect(isLostAnswer({})).toBe(true);
    expect(isLostAnswer(err(422, 'bad'))).toBe(false);
    expect(isStillRunning(err(409, 'op_running'))).toBe(true);
  });

  it('a row_changed error shows one note with a fresh-list button', async () => {
    mock.onPost('sanatorium/excel/rooms/preview').reply(200, { ...PREVIEW, rows: [{ row: 2, status: 'error', title: 'A', values: {}, changes: [], errors: [{ key: null, message: 'changed', code: 'row_changed' }, ] }, { row: 3, status: 'error', title: 'B', values: {}, changes: [], errors: [{ key: null, message: 'changed', code: 'row_changed' }] }] });
    await renderWithProviders(<ImportSheet entity="rooms" onClose={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('bulk-import-pick'));
    expect(await screen.findAllByTestId('bulk-import-stale')).toHaveLength(1);
    await fireEvent.press(screen.getByTestId('bulk-import-fresh'));
    await waitFor(() => expect(downloadAndSave).toHaveBeenCalled());
  });
});
