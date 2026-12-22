import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { invalidateAfterDelete } from '@/lib/invalidateAfterAction';
import {
  WORKSPACES_LIST,
  WORKSPACE_DETAIL,
  WORKSPACE_MEMBER,
  COLUMNS_LIST,
  CARDS_LIST,
  CARD_COMPLETE,
  CARD_UNCOMPLETE,
  CARD_REJECT,
  CARD_COMMENTS,
  CARD_DETAIL,
  CARD_MEMBER,
  CARD_LABEL,
  CARD_ATTACHMENTS,
  CARD_ATTACHMENT,
  CARD_CHECKLIST,
  CARD_CHECKLIST_ITEM,
  COLUMN_DETAIL,
  LABELS_LIST,
} from '@/api/urls';
import { appendFile, type UploadFile } from '@/api/formFile';
import type {
  Workspace,
  WorkspaceColumn,
  WorkspaceCard,
  WorkspaceCardFull,
  WorkspaceLabel,
  ChecklistItem,
  CardAttachment,
  CardComment,
} from '@/types';
import { orderCards, type CardChanges, type PositionPatch } from '../boardRules';
import { projectKeys } from './queries';

interface WorkspacePayload {
  name: string;
  description?: string;
}

interface CardPayload {
  title: string;
  description?: string;
  column_id: number;
}

// ── Request functions (pure data access; unit-testable without React) ────────
export function createWorkspace(payload: WorkspacePayload): Promise<Workspace> {
  return apiClient.post<Workspace>(WORKSPACES_LIST, payload).then((r) => r.data);
}

export function updateWorkspace(id: number, payload: WorkspacePayload): Promise<Workspace> {
  return apiClient.patch<Workspace>(WORKSPACE_DETAIL(id), payload).then((r) => r.data);
}

export function deleteWorkspace(id: number): Promise<void> {
  return apiClient.delete(WORKSPACE_DETAIL(id)).then(() => undefined);
}

export function addWorkspaceMember(workspaceId: number, memberId: number): Promise<void> {
  return apiClient.post(WORKSPACE_MEMBER(workspaceId, memberId)).then(() => undefined);
}

export function removeWorkspaceMember(workspaceId: number, memberId: number): Promise<void> {
  return apiClient.delete(WORKSPACE_MEMBER(workspaceId, memberId)).then(() => undefined);
}

export function createColumn(workspaceId: number, name: string): Promise<WorkspaceColumn> {
  return apiClient
    .post<WorkspaceColumn>(COLUMNS_LIST, { name, workspace_id: workspaceId })
    .then((r) => r.data);
}

export function createCard(payload: CardPayload): Promise<WorkspaceCard> {
  return apiClient.post<WorkspaceCard>(CARDS_LIST, payload).then((r) => r.data);
}

export function completeCard(id: number): Promise<void> {
  return apiClient.post(CARD_COMPLETE(id)).then(() => undefined);
}

export function uncompleteCard(id: number): Promise<void> {
  return apiClient.post(CARD_UNCOMPLETE(id)).then(() => undefined);
}

export function rejectCard(id: number): Promise<void> {
  return apiClient.post(CARD_REJECT(id)).then(() => undefined);
}

// Toggle a card's completion in one call — mirrors the board checkbox.
export function toggleCardComplete(card: WorkspaceCard): Promise<void> {
  return card.is_completed ? uncompleteCard(card.id) : completeCard(card.id);
}

// Post a comment on a card. The backend reads a single `text` field; we trim so
// the caller doesn't have to (an all-whitespace body should be blocked at the UI).
export function createCardComment(cardId: number, text: string): Promise<CardComment> {
  return apiClient
    .post<CardComment>(CARD_COMMENTS(cardId), { text: text.trim() })
    .then((r) => r.data);
}

export function updateCard(id: number, changes: CardChanges): Promise<void> {
  return apiClient.patch(CARD_DETAIL(id), changes).then(() => undefined);
}

// A body limited to column_id / position is a "move": assignees may do it, not only the creator.
export function moveCard(id: number, to: { column_id?: number; position?: number }): Promise<void> {
  return apiClient.patch(CARD_DETAIL(id), to).then(() => undefined);
}

export function deleteCard(id: number): Promise<void> {
  return apiClient.delete(CARD_DETAIL(id)).then(() => undefined);
}

export function setCardMember(cardId: number, employeeId: number, on: boolean): Promise<void> {
  const url = CARD_MEMBER(cardId, employeeId);
  return (on ? apiClient.post(url) : apiClient.delete(url)).then(() => undefined);
}

export function setCardLabel(cardId: number, labelId: number, on: boolean): Promise<void> {
  const url = CARD_LABEL(cardId, labelId);
  return (on ? apiClient.post(url) : apiClient.delete(url)).then(() => undefined);
}

export function createLabel(workspaceId: number, name: string, color: string): Promise<WorkspaceLabel> {
  return apiClient
    .post<WorkspaceLabel>(LABELS_LIST, { name: name.trim(), color, workspace_id: workspaceId })
    .then((r) => r.data);
}

export function addChecklistItem(cardId: number, title: string): Promise<ChecklistItem> {
  return apiClient.post<ChecklistItem>(CARD_CHECKLIST(cardId), { title: title.trim() }).then((r) => r.data);
}

export function updateChecklistItem(
  itemId: number,
  body: { title?: string; is_done?: boolean }
): Promise<ChecklistItem> {
  return apiClient.patch<ChecklistItem>(CARD_CHECKLIST_ITEM(itemId), body).then((r) => r.data);
}

export function deleteChecklistItem(itemId: number): Promise<void> {
  return apiClient.delete(CARD_CHECKLIST_ITEM(itemId)).then(() => undefined);
}

export async function uploadCardAttachment(
  cardId: number,
  file: UploadFile,
  onProgress?: (ratio: number) => void
): Promise<CardAttachment> {
  const fd = new FormData();
  await appendFile(fd, 'attachment_file', file);
  const res = await apiClient.post<CardAttachment>(CARD_ATTACHMENTS(cardId), fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    // A 50 MB file on a mobile network needs far longer than the default 30 s.
    timeout: 300_000,
    onUploadProgress: (e) => {
      if (e.total) onProgress?.(e.loaded / e.total);
    },
  });
  return res.data;
}

export function deleteCardAttachment(attachmentId: number): Promise<void> {
  return apiClient.delete(CARD_ATTACHMENT(attachmentId)).then(() => undefined);
}

// An empty color clears it: the server ignores null.
export function updateColumn(id: number, body: { name: string; color: string }): Promise<WorkspaceColumn> {
  return apiClient.patch<WorkspaceColumn>(COLUMN_DETAIL(id), body).then((r) => r.data);
}

export function deleteColumn(id: number): Promise<void> {
  return apiClient.delete(COLUMN_DETAIL(id)).then(() => undefined);
}

// ── Optimistic cache edits. Each returns the undo for a failed request. ──────
export async function optimisticCardDone(qc: QueryClient, card: WorkspaceCard, columnId: number) {
  const done = !card.is_completed;
  const set = (from: boolean | undefined, to: boolean | undefined) => {
    const flip = <T extends WorkspaceCard>(c: T): T =>
      c.id === card.id && c.is_completed === from ? { ...c, is_completed: to } : c;
    qc.setQueryData<WorkspaceCard[]>(projectKeys.cards(columnId), (list) => list?.map(flip));
    qc.setQueryData<WorkspaceCardFull>(projectKeys.card(card.id), (c) => c && flip(c));
  };
  await qc.cancelQueries({ queryKey: projectKeys.cards(columnId), exact: true });
  await qc.cancelQueries({ queryKey: projectKeys.card(card.id), exact: true });
  set(card.is_completed, done);
  return () => set(done, card.is_completed);
}

export async function optimisticMove(qc: QueryClient, card: WorkspaceCard, from: number, to: number) {
  const keys = [projectKeys.cards(from), projectKeys.cards(to), projectKeys.card(card.id)];
  await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey, exact: true })));
  const snapshot = keys.map((key) => [key, qc.getQueryData(key)] as const);
  qc.setQueryData<WorkspaceCard[]>(projectKeys.cards(from), (list) => list?.filter((c) => c.id !== card.id));
  qc.setQueryData<WorkspaceCard[]>(projectKeys.cards(to), (list) => list && [...list, { ...card, column_id: to }]);
  qc.setQueryData<WorkspaceCardFull>(projectKeys.card(card.id), (c) => c && { ...c, column_id: to });
  return () => snapshot.forEach(([key, data]) => qc.setQueryData(key, data));
}

export async function optimisticReorder(qc: QueryClient, columnId: number, patches: PositionPatch[]) {
  const key = projectKeys.cards(columnId);
  await qc.cancelQueries({ queryKey: key, exact: true });
  const before = qc.getQueryData<WorkspaceCard[]>(key);
  const next = new Map(patches.map((p) => [p.id, p.position]));
  qc.setQueryData<WorkspaceCard[]>(
    key,
    (list) => list && orderCards(list.map((c) => (next.has(c.id) ? { ...c, position: next.get(c.id) } : c)))
  );
  return () => qc.setQueryData(key, before);
}

export async function optimisticTick(qc: QueryClient, cardId: number, itemId: number, done: boolean) {
  const key = projectKeys.card(cardId);
  const set = (value: boolean) =>
    qc.setQueryData<WorkspaceCardFull>(key, (c) =>
      c && { ...c, checklist: c.checklist?.map((i) => (i.id === itemId ? { ...i, is_done: value } : i)) }
    );
  await qc.cancelQueries({ queryKey: key, exact: true });
  set(done);
  return () => set(!done);
}

/**
 * After deleting a workspace: drop the board's own detail query (cancel +
 * remove) and refresh only the my-workspaces list. Invalidating
 * `projectKeys.all` refetched the still-open board — `GET workspaces/{id}` →
 * 404 → a second, English error toast after the success (QA 2026-10-05).
 */
export function afterWorkspaceDeleted(qc: QueryClient, id: number): Promise<void> {
  return invalidateAfterDelete(qc, [projectKeys.detail(id)], projectKeys.myWorkspaces());
}

// ── Mutation hooks ──────────────────────────────────────────────────────────
// Each invalidates the whole projects subtree on success (one call refreshes
// the list, any open board detail and its per-column cards via the
// hierarchical key).
export function useCreateWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: createWorkspace,
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useUpdateWorkspace(id: number) {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: (payload: WorkspacePayload) => updateWorkspace(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useDeleteWorkspace() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: deleteWorkspace,
    onSuccess: (_data, id) => afterWorkspaceDeleted(qc, id),
  });
}

export function useCreateColumn(workspaceId: number) {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: (name: string) => createColumn(workspaceId, name),
    // New column shows up under the workspace detail (which carries columns).
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.detail(workspaceId) }),
  });
}

export function useCreateCard() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: (payload: CardPayload) => createCard(payload),
    // New card belongs to a single column — refresh that column's list, plus
    // the workspace list whose `cards_count` badges just changed.
    onSuccess: (_data, payload) => {
      qc.invalidateQueries({ queryKey: projectKeys.cards(payload.column_id) });
      qc.invalidateQueries({ queryKey: projectKeys.myWorkspaces() });
    },
  });
}

export function useToggleCardComplete() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself (toast / inline) — no second global toast.
    meta: { skipErrorToast: true },
    // The caller passes the column the card is rendered in — the board reads
    // cards via `columnCardsQuery(col.id)`, and the `card.column_id` field is
    // not guaranteed to come back on that response, so we invalidate off the
    // column the mutation was invoked from rather than trusting the card.
    mutationFn: ({ card }: { card: WorkspaceCard; columnId: number }) => toggleCardComplete(card),
    onMutate: ({ card, columnId }) => optimisticCardDone(qc, card, columnId),
    onError: (_error, _vars, undo) => undo?.(),
    // The column list, the open card detail (its `is_completed`/`completed_at`)
    // and the workspace counters — the detail and counters used to stay stale.
    onSuccess: (_data, { card, columnId }) => {
      qc.invalidateQueries({ queryKey: projectKeys.cards(columnId) });
      qc.invalidateQueries({ queryKey: projectKeys.card(card.id) });
      qc.invalidateQueries({ queryKey: projectKeys.myWorkspaces() });
    },
  });
}

export function useCreateCardComment(cardId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => createCardComment(cardId, text),
    // Only that card's comment thread needs refreshing after a post.
    onSuccess: () => qc.invalidateQueries({ queryKey: projectKeys.cardComments(cardId) }),
  });
}

// Every card-level change: the card, its column lists and the workspace counters follow.
// Settled, not success: a half-done batch must be re-read too.
function useCardMutation<V>(mutationFn: (vars: V) => Promise<unknown>) {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn,
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useUpdateCard(cardId: number) {
  return useCardMutation((changes: CardChanges) => updateCard(cardId, changes));
}

export function useSetCardMember(cardId: number) {
  return useCardMutation(({ id, on }: { id: number; on: boolean }) => setCardMember(cardId, id, on));
}

export function useSetCardLabel(cardId: number) {
  return useCardMutation(({ id, on }: { id: number; on: boolean }) => setCardLabel(cardId, id, on));
}

// The new label is attached to the open card right away, which is why it was created.
export function useCreateLabel(cardId: number, workspaceId: number) {
  return useCardMutation(async ({ name, color }: { name: string; color: string }) => {
    const label = await createLabel(workspaceId, name, color);
    await setCardLabel(cardId, label.id, true);
  });
}

export function useAddChecklistItem(cardId: number) {
  return useCardMutation((title: string) => addChecklistItem(cardId, title));
}

export function useRenameChecklistItem() {
  return useCardMutation(({ id, title }: { id: number; title: string }) =>
    updateChecklistItem(id, { title: title.trim() })
  );
}

export function useDeleteChecklistItem() {
  return useCardMutation(deleteChecklistItem);
}

export function useTickChecklistItem(cardId: number) {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: ({ id, done }: { id: number; done: boolean }) => updateChecklistItem(id, { is_done: done }),
    onMutate: ({ id, done }) => optimisticTick(qc, cardId, id, done),
    onError: (_error, _vars, undo) => undo?.(),
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useMoveCard() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: ({ card, to }: { card: WorkspaceCard; from: number; to: number }) =>
      moveCard(card.id, { column_id: to }),
    onMutate: ({ card, from, to }) => optimisticMove(qc, card, from, to),
    onError: (_error, _vars, undo) => undo?.(),
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useReorderCards() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: async ({ patches }: { columnId: number; patches: PositionPatch[] }) => {
      for (const p of patches) await moveCard(p.id, { position: p.position });
    },
    onMutate: ({ columnId, patches }) => optimisticReorder(qc, columnId, patches),
    onError: (_error, _vars, undo) => undo?.(),
    onSettled: () => qc.invalidateQueries({ queryKey: projectKeys.all }),
  });
}

export function useDeleteCard() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: deleteCard,
    // Drop the deleted card's queries first: refetching them would answer 404.
    onSuccess: (_data, id) =>
      invalidateAfterDelete(qc, [projectKeys.card(id), projectKeys.cardComments(id)], projectKeys.all),
  });
}

export function useUploadAttachment(cardId: number) {
  return useCardMutation(({ file, onProgress }: { file: UploadFile; onProgress?: (ratio: number) => void }) =>
    uploadCardAttachment(cardId, file, onProgress)
  );
}

export function useDeleteAttachment() {
  return useCardMutation(deleteCardAttachment);
}

export function useUpdateColumn() {
  return useCardMutation(({ id, ...body }: { id: number; name: string; color: string }) => updateColumn(id, body));
}

export function useDeleteColumn() {
  const qc = useQueryClient();
  return useMutation({
    // The screen shows this error itself — no second global toast.
    meta: { skipErrorToast: true },
    mutationFn: deleteColumn,
    onSuccess: (_data, id) =>
      invalidateAfterDelete(qc, [projectKeys.column(id), projectKeys.cards(id)], projectKeys.all),
  });
}
