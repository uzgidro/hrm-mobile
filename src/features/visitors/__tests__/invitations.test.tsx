import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { renderWithProviders, screen, fireEvent, waitFor } from '@/test/renderWithProviders';
import { useAuthStore } from '@/store/authStore';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import i18n from '@/i18n';
import { INVITATION, INVITATION_ACTION, INVITATIONS } from '@/api/urls';
import { InvitationsSection } from '../components/InvitationsSection';
import { buildInvitationBody, canCreateInvitation, invitationActions, invitationState } from '../utils/invitations';

jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/toast', () => ({ ...jest.requireActual('@/lib/toast'), toast: { success: jest.fn(), error: jest.fn() } }));

const host = { id: 1, type: 'employee', employee: { id: 5 } };
const open = { id: 3, valid_from: '2026-12-22T09:00:00', valid_until: '2026-12-22T11:00:00' };

describe('invitation rules', () => {
  it('only an employee account creates; actions follow the visit', () => {
    expect(canCreateInvitation(host as never)).toBe(true);
    expect(canCreateInvitation({ id: 1, type: 'admin' } as never)).toBe(false);
    expect(canCreateInvitation({ id: 1, type: 'employee' } as never)).toBe(false);
    expect(invitationActions(open)).toEqual({ accept: true, finish: false });
    expect(invitationActions({ ...open, accepted_at: 'x' })).toEqual({ accept: false, finish: true });
    expect(invitationActions({ ...open, accepted_at: 'x', finished_at: 'y' })).toEqual({ accept: false, finish: false });
    expect(invitationState({ ...open, is_invalid: true })).toBe('expired');
  });

  it('body is local wall time and the range is checked', () => {
    expect(buildInvitationBody(7, '2026-12-22T09:00:00', '2026-12-22T11:30:00', '  ')).toEqual({
      ok: true,
      body: { visitor_id: 7, valid_from: '2026-12-22T09:00:00', valid_until: '2026-12-22T11:30:00', description: null },
    });
    expect(buildInvitationBody(7, '2026-12-22T09:00:00', '2026-12-22T09:00:00', '')).toEqual({
      ok: false,
      error: 'visitors.invite.rangeError',
    });
  });
});

describe('InvitationsSection', () => {
  const mock = new MockAdapter(apiClient);
  beforeEach(async () => {
    await i18n.changeLanguage('uz-Latn');
    useAuthStore.setState({ user: host as never, isAuthenticated: true } as never);
    (toast.success as jest.Mock).mockClear();
    (toast.error as jest.Mock).mockClear();
    mock.onGet(INVITATIONS).reply(200, { items: [open], total: 1 });
  });
  afterEach(() => mock.reset());

  const render = () => renderWithProviders(<InvitationsSection visitorId={7} visitorName="Ali" />);

  it('creates an invitation', async () => {
    mock.onPost(INVITATIONS).reply(200, { id: 4 });
    await render();
    await fireEvent.press(await screen.findByTestId('invite-add'));
    await fireEvent.press(await screen.findByTestId('invite-save'));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(JSON.parse(mock.history.post[0]!.data)).toMatchObject({ visitor_id: 7, description: null });
  });

  it('makes the QR and shows it, marks received, deletes after confirmation', async () => {
    mock.onPost(INVITATION_ACTION(3, 'generate-qr')).reply(200, { ...open, qr_path: 'https://x.test/qr.png' });
    mock.onPost(INVITATION_ACTION(3, 'accept')).reply(200, open);
    mock.onDelete(INVITATION(3)).reply(403, { detail: 'Not allowed' });
    await render();
    await fireEvent.press(await screen.findByTestId('invite-qr-3'));
    expect(await screen.findByTestId('invite-qr-image')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('invite-accept-3'));
    await waitFor(() => expect(mock.history.post.map((r) => r.url)).toContain(INVITATION_ACTION(3, 'accept')));
    await fireEvent.press(screen.getByTestId('invite-delete-3'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Not allowed')));
    expect(confirm).toHaveBeenCalled();
  });
});
