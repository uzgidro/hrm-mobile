import MockAdapter from 'axios-mock-adapter';
import { QueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { LETTERS_LIST, ORDER_ACTS, ORDER_ACT_DETAIL, ORGANIZATION_BRANCHES, ZOOM_MEETINGS } from '@/api/urls';
import { lettersListQuery } from '@/features/letters/api/queries';
import { ordersListQuery } from '@/features/orders/api/queries';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import type { User } from '@/types';
import { wireBranchScope } from '../branchScope';

const master = { id: 5, type: 'master-admin', employee: null } as unknown as User;
const person = (branches: number[]) =>
  ({ id: 9, type: 'employee', employee: { id: 90, primary_organization_branch_id: branches[0], organization_branches: branches.map((id) => ({ id })) } }) as unknown as User;

let mock: MockAdapter;
let qc: QueryClient;
let unwire: () => void;
const signIn = (user: User, selected?: number | null) => {
  useAuthStore.setState({ user, isAuthenticated: true });
  useBranchStore.setState({ userId: user.id, selected, hydrated: true });
};
const branchOf = (url: string) => mock.history.get.filter((r) => r.url === url).map((r) => r.params?.organization_branch_id);

beforeEach(() => {
  mock = new MockAdapter(apiClient);
  mock.onGet(ORGANIZATION_BRANCHES).reply(200, [{ id: 7, name: 'GES' }, { id: 1, name: 'Bosh', is_head_office: true }]);
  mock.onAny().reply(200, { items: [], total: 0 });
  qc = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  unwire = wireBranchScope(qc);
});
afterEach(() => {
  unwire();
  qc.clear();
  mock.restore();
  useAuthStore.setState({ user: null, isAuthenticated: false });
  useBranchStore.setState({ userId: null, selected: undefined, hydrated: false });
});

it('all orders and all letters follow the chosen branch', async () => {
  signIn(master, 7);
  await qc.fetchInfiniteQuery(ordersListQuery({ tab: 'all' }));
  await qc.fetchInfiniteQuery(lettersListQuery({ tab: 'all' }));
  expect(branchOf(ORDER_ACTS)).toEqual([7]);
  expect(branchOf(LETTERS_LIST)).toEqual([7]);
});

it('what waits for me and what is mine comes from every branch', async () => {
  signIn(master, 7);
  await qc.fetchInfiniteQuery(ordersListQuery({ tab: 'action' }));
  await qc.fetchInfiniteQuery(ordersListQuery({ tab: 'mine', employeeId: 3 }));
  expect(branchOf(ORDER_ACTS)).toEqual([undefined, undefined]);
});

it('nothing chosen: the head office; «all branches»: no parameter', async () => {
  signIn(master);
  await apiClient.get(ORDER_ACTS);
  signIn(master, null);
  await apiClient.get(ORDER_ACTS);
  expect(branchOf(ORDER_ACTS)).toEqual([1, undefined]);
});

it('one branch only: the server limits, nothing is added; several: their own', async () => {
  signIn(person([29]));
  await apiClient.get(ORDER_ACTS);
  signIn(person([29, 1]), 1);
  await apiClient.get(ORDER_ACTS);
  expect(branchOf(ORDER_ACTS)).toEqual([undefined, 1]);
});

it('a named branch, null, other endpoints and writes are left alone', async () => {
  signIn(master, 7);
  await apiClient.get(ORDER_ACTS, { params: { organization_branch_id: 3 } });
  await apiClient.get(ORDER_ACTS, { params: { organization_branch_id: null } });
  await apiClient.get(ORDER_ACT_DETAIL(4));
  await apiClient.get(ZOOM_MEETINGS);
  await apiClient.post(ORDER_ACTS, {});
  expect(branchOf(ORDER_ACTS)).toEqual([3, null]);
  expect(branchOf(ORDER_ACT_DETAIL(4))).toEqual([undefined]);
  expect(branchOf(ZOOM_MEETINGS)).toEqual([undefined]);
  expect(mock.history.post[0].params).toBeUndefined();
});

it('another branch: rows of the previous one are dropped, the rest of the cache stays', () => {
  signIn(master, 7);
  qc.setQueryData(['order-acts', 'list', null], ['old']);
  qc.setQueryData(['dashboard', 'faces', 'orders', null, null], ['old']);
  qc.setQueryData(['me'], 'kept');
  useBranchStore.getState().setSelected(5, 1);
  expect(qc.getQueryData(['order-acts', 'list', null])).toBeUndefined();
  expect(qc.getQueryData(['dashboard', 'faces', 'orders', null, null])).toBeUndefined();
  expect(qc.getQueryData(['me'])).toBe('kept');
});
