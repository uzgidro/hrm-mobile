import { cardRights, canCreateCard, isBoardOwner } from '../permissions';
import type { User } from '@/types';

const employee = (id: number) => ({ type: 'employee', employee: { id } }) as unknown as User;
const admin = { type: 'admin' } as unknown as User;
const master = { type: 'master-admin', employee: { id: 99 } } as unknown as User;
const card = { created_by_id: 1, members: [{ member_id: 2 }, { member: { id: 3, legal_name: 'C' } }] };

describe('cardRights', () => {
  it('gives the creator everything', () => {
    expect(cardRights(card, employee(1))).toEqual({ edit: true, work: true, status: true });
  });

  it('lets an assignee work on the card but not edit it', () => {
    expect(cardRights(card, employee(2))).toEqual({ edit: false, work: true, status: true });
    expect(cardRights(card, employee(3))).toEqual({ edit: false, work: true, status: true });
  });

  it('gives a plain project member nothing', () => {
    expect(cardRights(card, employee(4))).toEqual({ edit: false, work: false, status: false });
  });

  it('gives an admin account without an employee record no status actions', () => {
    expect(cardRights(card, admin)).toEqual({ edit: true, work: true, status: false });
    expect(cardRights(card, master)).toEqual({ edit: true, work: true, status: true });
  });
});

describe('isBoardOwner / canCreateCard', () => {
  it('allows the creator and admin accounts only', () => {
    expect(isBoardOwner({ created_by_id: 1 }, employee(1))).toBe(true);
    expect(isBoardOwner({ created_by_id: 1 }, employee(2))).toBe(false);
    expect(isBoardOwner({ created_by_id: 1 }, admin)).toBe(true);
    const minister = { type: 'employee', employee: { id: 2 }, multi_org_role: 'ministr' } as unknown as User;
    expect(isBoardOwner({ created_by_id: 1 }, minister)).toBe(false);
  });

  it('needs an employee record to create a card', () => {
    expect(canCreateCard(employee(1))).toBe(true);
    expect(canCreateCard(admin)).toBe(false);
  });
});
