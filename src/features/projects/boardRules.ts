import type { ChecklistItem, WorkspaceCard, WorkspaceCardFull } from '@/types';

/** The backend's default upload cap (core/minio.py). */
export const MAX_ATTACHMENT_BYTES = 50 * 1024 * 1024;

/** Colours offered by web v2 for columns; labels use the same set. They are stored data, not theme. */
export const BOARD_SWATCHES = [
  // eslint-disable-next-line no-restricted-syntax -- values saved on the server, shared with web
  '#7C3AED', '#0A70C2', '#0EA5E9', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#64748B',
] as const;

export const PRIORITY_VALUES = [1, 2, 3, 4] as const;

export function checklistProgress(items: ChecklistItem[] | null | undefined) {
  const list = items ?? [];
  const done = list.filter((i) => i.is_done).length;
  return { done, total: list.length, ratio: list.length ? done / list.length : 0 };
}

/** The server's order: position ascending with unset last, then id. */
export function orderCards<T extends Pick<WorkspaceCard, 'id' | 'position'>>(cards: T[]): T[] {
  return [...cards].sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.id - b.id);
}

export interface PositionPatch {
  id: number;
  position: number;
}

/**
 * Position patches that swap a card with its neighbour. One midpoint patch when the
 * neighbours have positions; otherwise (new cards have none) the leading cards are numbered.
 */
export function reorderPlan(cards: WorkspaceCard[], cardId: number, step: -1 | 1): PositionPatch[] | null {
  const list = orderCards(cards);
  const from = list.findIndex((c) => c.id === cardId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return null;

  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  const prev = next[to - 1]?.position;
  const after = next[to + 1]?.position;
  const allSet = list.every((c) => c.position != null);
  const distinct = new Set(list.map((c) => c.position)).size === list.length;
  if (allSet && distinct) {
    const position =
      prev != null && after != null ? (prev + after) / 2 : after != null ? after - 1 : (prev as number) + 1;
    return [{ id: cardId, position }];
  }

  const hi = Math.max(from, to);
  const patches: PositionPatch[] = [];
  let last = 0;
  for (let i = 0; i < next.length; i++) {
    const c = next[i];
    if (i > hi && (c.position == null || c.position > last)) break;
    last += 1;
    if (c.position !== last) patches.push({ id: c.id, position: last });
  }
  return patches;
}

export interface CardDraft {
  title: string;
  description: string;
  start_date: string | null;
  end_date: string | null;
  priority: number | null;
}

export function cardDraft(card: WorkspaceCardFull): CardDraft {
  return {
    title: card.title ?? '',
    description: card.description ?? '',
    start_date: card.start_date ?? null,
    end_date: card.end_date ?? null,
    priority: card.priority ?? null,
  };
}

export type CardChanges = Partial<{
  title: string;
  description: string | null;
  start_date: string | null;
  end_date: string | null;
  priority: number | null;
}>;

/** Only the fields that differ, so an untouched field is never overwritten. */
export function cardChanges(card: WorkspaceCardFull, draft: CardDraft): CardChanges {
  const was = cardDraft(card);
  const out: CardChanges = {};
  if (draft.title.trim() !== was.title) out.title = draft.title.trim();
  if (draft.description.trim() !== was.description.trim()) out.description = draft.description.trim() || null;
  if (draft.start_date !== was.start_date) out.start_date = draft.start_date;
  if (draft.end_date !== was.end_date) out.end_date = draft.end_date;
  if (draft.priority !== was.priority) out.priority = draft.priority;
  return out;
}

export function isValidRange(start: string | null, end: string | null): boolean {
  return !start || !end || start <= end;
}
