import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { canAddTripMovement } from '@/utils/tripStatus';
import type { Letter, User } from '@/types';
import { addTripMovement } from '../api/mutations';

const mock = new MockAdapter(apiClient);
afterEach(() => mock.reset());

const form = { event_type: 'arrived' as const, event_date: '2026-12-22', branch_id: null, note: null };

it('POSTs the documented body', async () => {
  mock.onPost('letters/5/trip-movements').reply(200, { id: 1 });
  await expect(addTripMovement(5, form)).resolves.toEqual({ id: 1 });
  expect(JSON.parse(mock.history.post[0].data)).toEqual(form);
});

it('rejects on a refusal', async () => {
  mock.onPost('letters/5/trip-movements').reply(403, { detail: 'no' });
  await expect(addTripMovement(5, form)).rejects.toBeDefined();
});

const trip = (over: Partial<Letter> = {}) => ({
  id: 5, letter_type: 'business_trip', status: 'registered', organization_branch_id: 1,
  destination_branches: [{ id: 2, name: 'B' }], ...over,
}) as Letter;
const hr = (branch: number) => ({ type: 'employee', hr_branch_ids: [branch], employee: { id: 9 } }) as unknown as User;

it('is for the KADR of a trip branch or a master-admin, while the trip is open', () => {
  const admin = { type: 'master-admin' } as unknown as User;
  expect(canAddTripMovement(trip(), admin)).toBe(true);
  expect(canAddTripMovement(trip(), hr(2))).toBe(true);
  expect(canAddTripMovement(trip(), hr(3))).toBe(false);
  expect(canAddTripMovement(trip({ status: 'cancelled' }), admin)).toBe(false);
  expect(canAddTripMovement(trip({ letter_type: 'application' }), admin)).toBe(false);
});
