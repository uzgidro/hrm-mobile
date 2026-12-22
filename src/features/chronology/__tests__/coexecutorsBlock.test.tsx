import React from 'react';
import { renderWithProviders } from '@/test/renderWithProviders';
import { CoexecutorsBlock } from '../components/CoexecutorsBlock';
import type { ChronoStep } from '../utils/chrono';

const step = (over: Partial<ChronoStep>) => ({ id: 3, status: 'active', coexecutors: [], ...over }) as ChronoStep;
const run = jest.fn(() => Promise.resolve());

it('draws nothing when there is nobody and nobody may add', async () => {
  const view = await renderWithProviders(<CoexecutorsBlock step={step({})} busy={false} run={run} />);
  expect(view.queryByText('Ham-ijrochilar')).toBeNull();
});

it('follows the server flags for add and remove', async () => {
  const view = await renderWithProviders(
    <CoexecutorsBlock
      step={step({
        can_add_coexecutor: true,
        coexecutors: [
          { employee: { id: 1, legal_name: 'A' }, can_remove: true },
          { employee: { id: 2, legal_name: 'B' } },
        ],
      })}
      busy={false}
      run={run}
    />,
  );
  expect(view.getByText('Ham-ijrochi qo‘shish')).toBeTruthy();
  expect(view.getByTestId('coexecutor-remove-1')).toBeTruthy();
  expect(view.queryByTestId('coexecutor-remove-2')).toBeNull();
});
