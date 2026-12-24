import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import { renderWithProviders, fireEvent, waitFor } from '@/test/renderWithProviders';
import { router } from 'expo-router';
import CardDetailScreen from '../CardDetailScreen';

jest.mock('@/lib/confirm', () => ({ confirm: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/toast', () => ({
  ...jest.requireActual('@/lib/toast'),
  toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  useLocalSearchParams: () => ({ id: '1' }),
}));

const CARD = {
  id: 1,
  title: 'Report',
  column_id: 10,
  created_by_id: 1,
  members: [{ id: 1, member_id: 2, member: { id: 2, legal_name: 'Assignee' } }],
  checklist: [{ id: 7, title: 'Step one', is_done: false }],
};

describe('CardDetailScreen', () => {
  const mock = new MockAdapter(apiClient);
  const signIn = (id: number) =>
    useAuthStore.setState({ user: { type: 'employee', employee: { id } } as never });

  beforeEach(() => {
    mock.onGet('cards/1').reply(200, CARD);
    mock.onGet('cards/1/comments').reply(200, []);
    mock.onGet('columns/10').reply(200, { id: 10, name: 'To do', workspace_id: 3 });
    mock.onGet('workspaces/3').reply(200, { id: 3, name: 'Board', columns: [{ id: 10, name: 'To do' }] });
  });
  afterEach(() => mock.reset());

  it('shows the creator every action', async () => {
    signIn(1);
    const { findByTestId, getByTestId } = await renderWithProviders(<CardDetailScreen />);
    expect(await findByTestId('card-edit')).toBeTruthy();
    for (const id of ['card-delete', 'card-members', 'card-labels', 'check-add', 'file-pick', 'card-done']) {
      expect(getByTestId(id)).toBeTruthy();
    }
  });

  it('shows an assignee the work actions only', async () => {
    signIn(2);
    const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<CardDetailScreen />);
    expect(await findByTestId('file-pick')).toBeTruthy();
    expect(getByTestId('card-done')).toBeTruthy();
    expect(queryByTestId('card-edit')).toBeNull();
    expect(queryByTestId('card-delete')).toBeNull();
    expect(queryByTestId('card-labels')).toBeNull();
  });

  it('moves the card with a column-only body and deletes it', async () => {
    signIn(1);
    mock.onGet('workspaces/3').reply(200, {
      id: 3,
      columns: [{ id: 10, name: 'To do' }, { id: 11, name: 'Doing' }],
    });
    mock.onGet('cards').reply(200, []);
    mock.onPatch('cards/1').reply(200, {});
    mock.onDelete('cards/1').reply(200, {});
    const { findByTestId, findByRole, getByTestId } = await renderWithProviders(<CardDetailScreen />);
    // The column's name comes before the board; the row opens the picker only once the board is there.
    await fireEvent.press(await findByRole('button', { name: 'To do' }));
    await fireEvent.press(await findByTestId('move-to-11'));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ column_id: 11 });

    await fireEvent.press(getByTestId('card-delete'));
    await waitFor(() => expect(router.back).toHaveBeenCalled());
    expect(mock.history.delete[0].url).toBe('cards/1');
  });

  it('saves only the edited field', async () => {
    signIn(1);
    mock.onPatch('cards/1').reply(200, {});
    const { findByTestId } = await renderWithProviders(<CardDetailScreen />);
    await fireEvent.press(await findByTestId('card-edit'));
    await fireEvent.changeText(await findByTestId('card-title-input'), 'New name');
    await fireEvent.press(await findByTestId('card-save'));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ title: 'New name' });
  });

  it('ticks a checklist item with the documented body', async () => {
    signIn(2);
    mock.onPatch('cards/checklist/7').reply(200, {});
    const { findByTestId } = await renderWithProviders(<CardDetailScreen />);
    await fireEvent.press(await findByTestId('check-7'));
    await waitFor(() => expect(mock.history.patch).toHaveLength(1));
    expect(JSON.parse(mock.history.patch[0].data)).toEqual({ is_done: true });
  });
});
