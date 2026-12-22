import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import {
  DEPARTMENTS_LIST,
  JOB_POSITIONS_LIST,
  WORK_LEAVE_APPROVE_TRANSFER,
  WORK_LEAVE_REJECT_TRANSFER,
  WORK_LEAVES_TRANSFERS_INCOMING,
} from '@/api/urls';
import i18n from '@/i18n';
import { approveTransfer, rejectTransfer } from '../api/mutations';
import { IncomingTransfers } from '../components/IncomingTransfers';

const mock = new MockAdapter(apiClient);
const row = {
  id: 31,
  employee: { id: 9, legal_name: 'Aliyev Vali' },
  type: 'boshqa_filialga_otkazish',
  start_date: '2026-12-25T00:00:00',
  transfer_to_branch: { id: 4, name: 'Chorvoq GES' },
  from_branch: { id: 1, name: 'Ijro apparati' },
  from_department: { id: 2, name: 'IT' },
};

beforeEach(async () => {
  await i18n.changeLanguage('uz-Latn');
});
afterEach(() => {
  mock.reset();
  mock.resetHistory();
});

describe('transfer requests', () => {
  it('approve sends exactly the post; reject sends the reason or null', async () => {
    mock.onPost().reply(200, {});
    await approveTransfer(31, { department_id: 2, job_position_id: 3 });
    await rejectTransfer(31, '  o‘rin yo‘q ');
    await rejectTransfer(31, ' ');
    expect(mock.history.post.map((r) => [r.url, JSON.parse(r.data)])).toEqual([
      ['work-leaves/31/approve-transfer', { department_id: 2, job_position_id: 3 }],
      ['work-leaves/31/reject-transfer', { reason: 'o‘rin yo‘q' }],
      ['work-leaves/31/reject-transfer', { reason: null }],
    ]);
  });
});

describe('IncomingTransfers', () => {
  it('nothing waiting — no block', async () => {
    mock.onGet(WORK_LEAVES_TRANSFERS_INCOMING).reply(200, []);
    await renderWithProviders(<IncomingTransfers branchId={4} />);
    await waitFor(() => expect(mock.history.get).toHaveLength(1));
    expect(mock.history.get[0].params).toEqual({ organization_branch_id: 4 });
    expect(screen.queryByTestId('incoming-title')).toBeNull();
  });

  it('accept: count, the receiving branch’s lists, both fields required', async () => {
    mock.onGet(WORK_LEAVES_TRANSFERS_INCOMING).reply(200, [row]);
    mock.onGet(DEPARTMENTS_LIST).reply(200, { items: [{ id: 2, name: 'Sexlar' }], total: 1 });
    mock.onGet(JOB_POSITIONS_LIST).reply(200, { items: [{ id: 3, name: 'Usta' }], total: 1 });
    mock.onPost(WORK_LEAVE_APPROVE_TRANSFER(31)).reply(200, {});
    await renderWithProviders(<IncomingTransfers branchId={undefined} />);
    expect(await screen.findByText(i18n.t('tempOrders.incomingTitle', { total: 1 }))).toBeTruthy();

    await fireEvent.press(screen.getByTestId('accept-31'));
    expect(
      screen.getByText(i18n.t('tempOrders.acceptHint', { name: 'Aliyev Vali', date: '25.12.2026', branch: 'Chorvoq GES' })),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('accept-confirm'));
    expect(screen.getByText(i18n.t('tempOrders.postRequired'))).toBeTruthy();
    await waitFor(() => expect(mock.history.get.length).toBeGreaterThanOrEqual(3));
    expect(mock.history.get.find((r) => r.url === DEPARTMENTS_LIST)?.params.organization_branch_id).toBe(4);

    await fireEvent.press(screen.getAllByText(i18n.t('tempOrders.pick'))[0]);
    await fireEvent.press(await screen.findByText('Sexlar'));
    await fireEvent.press(screen.getByText(i18n.t('tempOrders.pick')));
    await fireEvent.press(await screen.findByText('Usta'));
    await fireEvent.press(screen.getByTestId('accept-confirm'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ department_id: 2, job_position_id: 3 });
  });

  it('reject: names the person, shows the server’s refusal', async () => {
    mock.onGet(WORK_LEAVES_TRANSFERS_INCOMING).reply(200, [row]);
    mock.onPost(WORK_LEAVE_REJECT_TRANSFER(31)).reply(400, { detail: 'So‘rov allaqachon hal qilingan' });
    await renderWithProviders(<IncomingTransfers branchId={undefined} />);
    await fireEvent.press(await screen.findByTestId('reject-31'));
    expect(screen.getByText(i18n.t('tempOrders.rejectHint', { name: 'Aliyev Vali' }))).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('reject-reason'), 'o‘rin yo‘q');
    await fireEvent.press(screen.getByTestId('reject-confirm'));
    expect(await screen.findByText('So‘rov allaqachon hal qilingan')).toBeTruthy();
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ reason: 'o‘rin yo‘q' });
  });

  it('load error offers a retry', async () => {
    mock.onGet(WORK_LEAVES_TRANSFERS_INCOMING).reply(500);
    await renderWithProviders(<IncomingTransfers branchId={undefined} />);
    expect(await screen.findByText(i18n.t('tempOrders.incomingError'))).toBeTruthy();
  });
});
