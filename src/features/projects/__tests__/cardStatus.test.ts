import { cardStatus } from '../cardStatus';
import type { WorkspaceCardFull } from '@/types';

const card = (over: Partial<WorkspaceCardFull> = {}): WorkspaceCardFull => ({
  id: 1,
  title: 'T',
  ...over,
});

describe('cardStatus', () => {
  it('is "rejected" when rejected_at is set (takes priority)', () => {
    expect(cardStatus(card({ rejected_at: '2026-07-01T00:00:00' }))).toBe('rejected');
    // rejected wins even if is_completed somehow set
    expect(cardStatus(card({ rejected_at: '2026-07-01T00:00:00', is_completed: true }))).toBe('rejected');
  });

  it('is "completed" when is_completed and not rejected', () => {
    expect(cardStatus(card({ is_completed: true }))).toBe('completed');
  });

  it('is "active" otherwise', () => {
    expect(cardStatus(card())).toBe('active');
    expect(cardStatus(card({ is_completed: false }))).toBe('active');
  });
});
