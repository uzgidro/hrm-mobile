import React, { useState } from 'react';
import { Text } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { act, renderWithProviders } from '@/test/renderWithProviders';
import { useOrderPrefill } from '../hooks/useOrderPrefill';
import type { Approver } from '../components/ApproversEditor';

const mock = new MockAdapter(apiClient);
afterEach(() => mock.reset());

const answer = {
  category_id: 3, leadership_employee_ids: [11], approvers: [{ employee_id: 12, can_edit_document: true }],
  familiarizer_department_ids: [4], text_template: 'A {start}', text: 'A matni',
};

let api: ReturnType<typeof useOrderPrefill>;
let form: { leadershipId: number | null; approvers: Approver[]; departmentIds: number[]; description: string };

function Probe({ typed }: { typed: string }) {
  const [leadershipId, setLeadershipId] = useState<number | null>(null);
  const [approvers, setApprovers] = useState<Approver[]>([]);
  const [departmentIds, setDepartmentIds] = useState<number[]>([]);
  const [description, setDescription] = useState(typed);
  // eslint-disable-next-line react-hooks/globals
  form = { leadershipId, approvers, departmentIds, description };
  // eslint-disable-next-line react-hooks/globals
  api = useOrderPrefill({
    enabled: true, categoryId: 3, branchId: 5, values: {},
    leadershipId, setLeadershipId, approvers, setApprovers, departmentIds, setDepartmentIds, description, setDescription,
  });
  return <Text>probe</Text>;
}

const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 200)));

it('fills empty fields from the branch defaults, keeps typed text, and clears on demand', async () => {
  mock.onGet('order-act-categories/3/defaults').reply(200, answer);
  await renderWithProviders(<Probe typed="o‘z matnim" />);
  await settle();
  expect(mock.history.get[0].params).toMatchObject({ organization_branch_id: 5 });
  expect(form).toEqual({
    leadershipId: 11, approvers: [{ employee_id: 12, can_edit_document: true }], departmentIds: [4], description: 'o‘z matnim',
  });
  expect(api.prefilled).toBe(true);
  expect(api.needsTemplateInputs).toBe(true);

  await act(async () => api.clear());
  expect(form).toEqual({ leadershipId: null, approvers: [], departmentIds: [], description: 'o‘z matnim' });
  expect(api.prefilled).toBe(false);
});

it('leaves the form alone when the request fails', async () => {
  mock.onGet('order-act-categories/3/defaults').reply(500);
  await renderWithProviders(<Probe typed="" />);
  await settle();
  expect(form).toEqual({ leadershipId: null, approvers: [], departmentIds: [], description: '' });
});
