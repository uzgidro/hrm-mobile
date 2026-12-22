import { cardChanges, cardDraft, checklistProgress, isValidRange, orderCards, reorderPlan } from '../boardRules';
import type { WorkspaceCard, WorkspaceCardFull } from '@/types';

const cards = (...positions: (number | null)[]): WorkspaceCard[] =>
  positions.map((position, i) => ({ id: i + 1, position }));

const apply = (list: WorkspaceCard[], plan: { id: number; position: number }[]) =>
  orderCards(list.map((c) => ({ ...c, position: plan.find((p) => p.id === c.id)?.position ?? c.position }))).map(
    (c) => c.id
  );

describe('reorderPlan', () => {
  it('patches one card with the midpoint when positions exist', () => {
    expect(reorderPlan(cards(1, 2, 3), 3, -1)).toEqual([{ id: 3, position: 1.5 }]);
    expect(reorderPlan(cards(1, 2, 3), 2, -1)).toEqual([{ id: 2, position: 0 }]);
    expect(reorderPlan(cards(1, 2, 3), 2, 1)).toEqual([{ id: 2, position: 4 }]);
  });

  it.each([
    [[null, null, null], 3, -1, [1, 3, 2]],
    [[null, null, null], 1, 1, [2, 1, 3]],
    [[5, null, null], 1, 1, [2, 1, 3]],
    [[1, 1, 2], 2, -1, [2, 1, 3]],
  ] as const)('keeps the wanted order for %j', (positions, id, step, order) => {
    const list = cards(...positions);
    expect(apply(list, reorderPlan(list, id, step)!)).toEqual(order);
  });

  it('returns null at the ends', () => {
    expect(reorderPlan(cards(1, 2), 1, -1)).toBeNull();
    expect(reorderPlan(cards(1, 2), 2, 1)).toBeNull();
  });
});

describe('card edit rules', () => {
  const card = { id: 1, title: 'A', description: 'd', start_date: '2026-01-01', end_date: null, priority: 2 } as unknown as WorkspaceCardFull;

  it('sends only what changed', () => {
    expect(cardChanges(card, cardDraft(card))).toEqual({});
    expect(cardChanges(card, { ...cardDraft(card), title: ' B ', description: ' ', priority: null })).toEqual({
      title: 'B',
      description: null,
      priority: null,
    });
  });

  it('rejects a due date before the start', () => {
    expect(isValidRange('2026-02-01', '2026-01-01')).toBe(false);
    expect(isValidRange(null, '2026-01-01')).toBe(true);
  });

  it('counts checklist progress', () => {
    expect(checklistProgress([{ id: 1, is_done: true }, { id: 2 }])).toEqual({ done: 1, total: 2, ratio: 0.5 });
    expect(checklistProgress(null).ratio).toBe(0);
  });
});
