import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import {
  addChecklistItem,
  createLabel,
  deleteCard,
  deleteCardAttachment,
  deleteChecklistItem,
  deleteColumn,
  moveCard,
  optimisticCardDone,
  optimisticMove,
  optimisticReorder,
  optimisticTick,
  setCardLabel,
  setCardMember,
  updateCard,
  updateChecklistItem,
  updateColumn,
  uploadCardAttachment,
} from '../mutations';
import { projectKeys } from '../queries';

let mock: MockAdapter;
beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onAny().reply(200, { id: 1 });
});
afterEach(() => mock.restore());

const last = () => {
  const all = Object.values(mock.history).flat();
  const req = all[all.length - 1];
  return [req.method, req.url, typeof req.data === 'string' ? JSON.parse(req.data) : undefined];
};

it.each([
  ['updateCard', () => updateCard(5, { title: 'T', priority: null }), ['patch', 'cards/5', { title: 'T', priority: null }]],
  ['moveCard', () => moveCard(5, { column_id: 3 }), ['patch', 'cards/5', { column_id: 3 }]],
  ['deleteCard', () => deleteCard(5), ['delete', 'cards/5', undefined]],
  ['add member', () => setCardMember(5, 7, true), ['post', 'cards/5/members/7', undefined]],
  ['remove member', () => setCardMember(5, 7, false), ['delete', 'cards/5/members/7', undefined]],
  ['add label', () => setCardLabel(5, 2, true), ['post', 'cards/5/labels/2', undefined]],
  ['remove label', () => setCardLabel(5, 2, false), ['delete', 'cards/5/labels/2', undefined]],
  ['createLabel', () => createLabel(4, ' L ', '#111111'), ['post', 'labels', { name: 'L', color: '#111111', workspace_id: 4 }]],
  ['addChecklistItem', () => addChecklistItem(5, ' x '), ['post', 'cards/5/checklist', { title: 'x' }]],
  ['tick', () => updateChecklistItem(9, { is_done: true }), ['patch', 'cards/checklist/9', { is_done: true }]],
  ['deleteChecklistItem', () => deleteChecklistItem(9), ['delete', 'cards/checklist/9', undefined]],
  ['deleteCardAttachment', () => deleteCardAttachment(8), ['delete', 'cards/attachments/8', undefined]],
  ['updateColumn', () => updateColumn(3, { name: 'N', color: '' }), ['patch', 'columns/3', { name: 'N', color: '' }]],
  ['deleteColumn', () => deleteColumn(3), ['delete', 'columns/3', undefined]],
])('%s sends the documented request', async (_name, run, expected) => {
  await run();
  expect(last()).toEqual(expected);
});

it('uploads as multipart under attachment_file', async () => {
  await uploadCardAttachment(5, { uri: 'file:///a.pdf', name: 'a.pdf', mimeType: 'application/pdf' });
  const req = mock.history.post[0];
  expect(req.url).toBe('cards/5/attachments');
  expect(req.headers?.['Content-Type']).toBe('multipart/form-data');
  expect(req.timeout).toBe(300_000);
});

it('passes a server refusal through', async () => {
  mock.resetHandlers();
  mock.onDelete('cards/5').reply(403, { code: 'card_owner_forbidden' });
  await expect(deleteCard(5)).rejects.toMatchObject({ response: { status: 403 } });
});

describe('optimistic edits and rollback', () => {
  const card = { id: 1, column_id: 10, is_completed: false };
  const setup = () => {
    const qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
    qc.setQueryData(projectKeys.cards(10), [card, { id: 2, column_id: 10 }]);
    qc.setQueryData(projectKeys.cards(11), []);
    qc.setQueryData(projectKeys.card(1), { ...card, checklist: [{ id: 7, is_done: false }] });
    return qc;
  };
  const read = (qc: QueryClient, key: readonly unknown[]) => qc.getQueryData<any>(key);

  it('completes a card and undoes it', async () => {
    const qc = setup();
    const undo = await optimisticCardDone(qc, card, 10);
    expect(read(qc, projectKeys.cards(10))[0].is_completed).toBe(true);
    undo();
    expect(read(qc, projectKeys.cards(10))[0].is_completed).toBe(false);
    expect(read(qc, projectKeys.card(1)).is_completed).toBe(false);
  });

  it('moves a card between columns and undoes it', async () => {
    const qc = setup();
    const undo = await optimisticMove(qc, card, 10, 11);
    expect(read(qc, projectKeys.cards(11))).toHaveLength(1);
    expect(read(qc, projectKeys.cards(10))).toHaveLength(1);
    expect(read(qc, projectKeys.card(1)).column_id).toBe(11);
    undo();
    expect(read(qc, projectKeys.cards(11))).toHaveLength(0);
    expect(read(qc, projectKeys.card(1)).column_id).toBe(10);
  });

  it('reorders a column and undoes it', async () => {
    const qc = setup();
    const undo = await optimisticReorder(qc, 10, [{ id: 2, position: 1 }]);
    expect(read(qc, projectKeys.cards(10))[0].id).toBe(2);
    undo();
    expect(read(qc, projectKeys.cards(10))[0].id).toBe(1);
  });

  it('ticks a checklist item and undoes it', async () => {
    const qc = setup();
    const undo = await optimisticTick(qc, 1, 7, true);
    expect(read(qc, projectKeys.card(1)).checklist[0].is_done).toBe(true);
    undo();
    expect(read(qc, projectKeys.card(1)).checklist[0].is_done).toBe(false);
  });
});
