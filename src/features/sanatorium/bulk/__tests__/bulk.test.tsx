// Excel import sheet, bulk edit sheet and row selection of the sanatorium lists.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { SANATORIUM_GUESTS } from '@/api/urls';
import { downloadAndSave } from '@/lib/saveFile';
import GuestsScreen from '../../screens/GuestsScreen';
import { BulkEditSheet } from '../BulkEditSheet';
import { BulkToolbar } from '../BulkToolbar';
import { ImportSheet } from '../ImportSheet';
import { isLostAnswer, isStillRunning, runBulkParts } from '../api';
import { sanKeys } from '../../api/queries';
import { useQueryClient } from '@tanstack/react-query';
import { useSelection } from '../useSelection';
import { buildChanges, BULK_FIELDS } from '../fields';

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

describe('buildChanges', () => {
  it('sends only the ticked fields and turns money / int into the wire format', () => {
    const r = buildChanges(BULK_FIELDS.rooms!, { capacity: { on: true, value: '3' }, price_per_day: { on: true, value: '150000,5' }, floor: { on: false, value: '9' }, building: { on: true, value: '  ' } });
    expect(r.error).toBeNull();
    expect(r.changes).toEqual({ capacity: 3, price_per_day: '150000.50', building: null });
  });
  it('names the field with a bad value', () => {
    expect(buildChanges(BULK_FIELDS.rooms!, { capacity: { on: true, value: 'x' } }).error).toBe('capacity');
  });
});

describe('BulkEditSheet', () => {
  it('shows why save is off, checks with dry_run, then saves', async () => {
    mock.onPost('sanatorium/bulk/diets').reply((cfg) => {
      const body = JSON.parse(cfg.data);
      return [200, { total: 2, succeeded: 2, failed: 0, results: [1, 2].map((id) => ({ id, title: `D${id}`, ok: true, message: null, changes: [{ key: 'is_active', label: 'Faol', old: 'ha', new: 'yo\'q' }] })), _dry: body.dry_run }];
    });
    const onDone = jest.fn();
    await renderWithProviders(<BulkEditSheet entity="diets" ids={[1, 2]} onClose={jest.fn()} onDone={onDone} />);
    // nothing ticked: both buttons off and the reason is on screen
    expect(screen.getByTestId('bulk-reason')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-check'));
    expect(mock.history.post).toHaveLength(0);

    await fireEvent(screen.getByTestId('bulk-on-is_active'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('bulk-check'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    const first = mock.history.post[0]!;
    expect(JSON.parse(first.data)).toEqual({ ids: [1, 2], changes: { is_active: false }, dry_run: true });
    expect(first.params).toEqual({ lang: 'uz' });
    expect(await screen.findByTestId('bulk-result')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('bulk-save'));
    await waitFor(() => expect(mock.history.post).toHaveLength(2));
    expect(JSON.parse(mock.history.post[1]!.data).dry_run).toBe(false);
    await waitFor(() => expect(onDone).toHaveBeenCalledWith([]));
  });

  it('refuses to save before the check ran', async () => {
    await renderWithProviders(<BulkEditSheet entity="diets" ids={[1]} onClose={jest.fn()} onDone={jest.fn()} />);
    await fireEvent(screen.getByTestId('bulk-on-is_active'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('bulk-save'));
    expect(mock.history.post).toHaveLength(0);
    expect(screen.getByTestId('bulk-reason')).toBeTruthy();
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
  it('op_id: absent on the check, present on the write, the same one on a repeat after a lost answer', async () => {
    let n = 0;
    mock.onPost('sanatorium/bulk/diets').reply((cfg) => {
      const b = JSON.parse(cfg.data);
      if (b.dry_run) return [200, OK([1])];
      n += 1;
      return n === 1 ? Promise.reject(Object.assign(new Error('Network Error'), { isAxiosError: true })) : [200, OK([1])];
    });
    await renderWithProviders(<BulkEditSheet entity="diets" ids={[1]} onClose={jest.fn()} onDone={jest.fn()} />);
    await fireEvent(screen.getByTestId('bulk-on-is_active'), 'valueChange', true);
    await fireEvent.press(screen.getByTestId('bulk-check'));
    await screen.findByTestId('bulk-result');
    await fireEvent.press(screen.getByTestId('bulk-save'));
    expect(await screen.findByTestId('bulk-lost')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('bulk-repeat'));
    await waitFor(() => expect(mock.history.post).toHaveLength(3));
    const [dry, w1, w2] = mock.history.post.map((r) => JSON.parse(r.data));
    expect(dry.op_id).toBeUndefined();
    expect(w1.op_id).toBeTruthy();
    expect(w2.op_id).toBe(w1.op_id);
    expect(mock.history.post[1]!.timeout).toBe(300000);
  });

  it('any change of the form drops the check, so Save is off again', async () => {
    mock.onPost('sanatorium/bulk/rooms').reply(200, OK([1]));
    await renderWithProviders(<BulkEditSheet entity="rooms" ids={[1]} onClose={jest.fn()} onDone={jest.fn()} />);
    await fireEvent(screen.getByTestId('bulk-on-is_active'), 'valueChange', true);
    await fireEvent(screen.getByTestId('bulk-price-on'), 'valueChange', true);
    await fireEvent.changeText(screen.getByTestId('bulk-price-value'), '10');
    await fireEvent.press(screen.getByTestId('bulk-check'));
    await screen.findByTestId('bulk-result');
    await fireEvent.changeText(screen.getByTestId('bulk-price-round'), '1000');
    expect(screen.queryByTestId('bulk-result')).toBeNull();
    expect(screen.getByTestId('bulk-reason')).toBeTruthy();
  });

  it('more than 500 ids go in parts, one op_id each', async () => {
    mock.onPost('sanatorium/bulk/guests').reply((cfg) => [200, OK(JSON.parse(cfg.data).ids)]);
    const ids = Array.from({ length: 1200 }, (_, i) => i + 1);
    const out = await runBulkParts('guests', { changes: { address: 'x' } }, ids, ['a', 'b', 'c']);
    const bodies = mock.history.post.map((r) => JSON.parse(r.data));
    expect(bodies.map((b) => b.ids.length)).toEqual([500, 500, 200]);
    expect(bodies.map((b) => b.op_id)).toEqual(['a', 'b', 'c']);
    expect(out.succeeded).toBe(1200);
  });

  it('the picked rows are dropped when the filter key changes', async () => {
    const Probe = ({ k }: { k: string }) => {
      const sel = useSelection(k);
      return <BulkToolbar entity="seasons" sel={sel} allIds={[1, 2]} blockReason={sel.count > 0 ? 'mixed' : null} />;
    };
    mock.onGet('sanatorium/excel').reply(200, { entities: [] });
    setUser(['registrar']);
    const r = await renderWithProviders(<Probe k="a" />);
    await fireEvent.press(await screen.findByTestId('bulk-select'));
    await fireEvent.press(screen.getByTestId('bulk-all'));
    expect(screen.getByTestId('bulk-count')).toHaveTextContent(/2/);
    // a picked row with a block reason: the edit button is off and says why
    expect(screen.getByTestId('bulk-edit-reason')).toHaveTextContent('mixed');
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
    let client: ReturnType<typeof useQueryClient>;
    const Spy = () => {
      client = useQueryClient();
      return null;
    };
    await renderWithProviders(<><Spy /><BulkToolbar entity="rooms" /></>);
    expect(await screen.findByTestId('excel-open')).toBeTruthy();
    await act(async () => {
      await client!.invalidateQueries({ queryKey: sanKeys.all });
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
