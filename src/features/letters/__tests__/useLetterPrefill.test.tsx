import React, { useState } from 'react';
import { Text } from 'react-native';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { act, renderWithProviders } from '@/test/renderWithProviders';
import { useLetterPrefill } from '../hooks/useLetterPrefill';

const mock = new MockAdapter(apiClient);
afterEach(() => mock.reset());

let form: { main: number | null; agreers: number[]; leaders: number[] };

function Probe({ chosen }: { chosen: number | null }) {
  const [main, setMain] = useState<number | null>(chosen);
  const [agreers, setAgreers] = useState<number[]>([]);
  const [leaders, setLeaders] = useState<number[]>([]);
  // eslint-disable-next-line react-hooks/globals
  form = { main, agreers, leaders };
  useLetterPrefill({
    enabled: true, branchId: 5, letterType: 'explanatory',
    addresseeIds: [1, 2], agreerIds: [2, 3], leaderIds: [],
    mainSignerId: main, setMainSignerId: setMain, agreers, setAgreers, leaders, setLeaders,
  });
  return <Text>probe</Text>;
}

const answer = {
  letter_type: 'explanatory', organization_branch_id: 5, source: 'standard',
  addressee_employee_id: 1, agreement_employee_ids: [3, 99],
};

it('fills the signers that are among the candidates', async () => {
  mock.onGet('letter-defaults/prefill').reply(200, answer);
  await renderWithProviders(<Probe chosen={null} />);
  await act(() => new Promise<void>((r) => setTimeout(r, 200)));
  expect(mock.history.get[0].params).toEqual({ organization_branch_id: 5, letter_type: 'explanatory' });
  expect(form).toEqual({ main: 1, agreers: [3], leaders: [] });
});

it('keeps the addressee the user already chose', async () => {
  mock.onGet('letter-defaults/prefill').reply(200, answer);
  await renderWithProviders(<Probe chosen={2} />);
  await act(() => new Promise<void>((r) => setTimeout(r, 200)));
  expect(form.main).toBe(2);
});
