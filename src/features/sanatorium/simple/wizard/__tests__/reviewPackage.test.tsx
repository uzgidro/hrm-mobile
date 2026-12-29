// A package the server is going to refuse is named on the review step and can be taken off.
import React from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import { fireEvent, renderWithProviders, screen, waitFor } from '@/test/renderWithProviders';
import type { ArrivalOptions, OptionPackage } from '../../types';
import { StepReview } from '../StepReview';
import { derive, emptyState, newMember, type WizState } from '../state';

const mock = new MockAdapter(apiClient);
const pkg: OptionPackage = { id: 5, name_uz: 'Davolanish', nights: 10, price: '100', guest_types: ['treatment'], is_active: true };
const options = (packages: OptionPackage[]) => ({ rooms: [], suggested_room_id: null, doctors: [], suggested_doctor_id: null, suggested_exam_at: null, nurses: [], suggested_nurse_id: null, diets: [], default_diet_id: null, packages, exam_required: false, warnings: [] }) as ArrivalOptions;
const base: WizState = { ...emptyState('2026-12-11'), start: '2026-12-11', end: '2026-12-21', guestType: 'treatment', packageId: '5', members: [newMember({ full_name: 'Aliyev Vali' })] };

async function show(over: Partial<WizState>, packages: OptionPackage[]) {
  mock.reset();
  mock.onGet('sanatorium/me').reply(200, { features: { packages: true } });
  mock.onAny().reply(200, {});
  const set = jest.fn();
  const s = { ...base, ...over };
  const o = options(packages);
  await renderWithProviders(<StepReview s={s} set={set} o={o} d={derive(s, o, 14)} limit={14} go={() => undefined} mealsStep={false} />);
  await screen.findByTestId('rev-more');
  return set;
}

describe('StepReview package', () => {
  it.each([
    ['a stay shorter than the package', { end: '2026-12-20' }, [pkg], 'period_shorter_than_package'],
    ['another guest type', { guestType: 'rest' as const }, [pkg], 'package_not_allowed'],
    ['switched off', {}, [{ ...pkg, is_active: false }], 'package_inactive'],
  ])('%s: named, and removable', async (_name, over, list, code) => {
    const set = await show(over, list);
    expect(await screen.findByText(new RegExp(i18n.t(`sanatorium.errors.${code}`, { nights: 10 }).replace(/[()]/g, '\\$&')))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('rev-package-remove'));
    expect(set).toHaveBeenCalledWith({ packageId: '' });
  });
  it('left out by an older server: still warned about', async () => {
    await show({}, []);
    expect(await screen.findByText(i18n.t('sanFlow.review.packageLost'))).toBeTruthy();
  });
  it('a package that fits: no warning', async () => {
    await show({}, [pkg]);
    await waitFor(() => expect(mock.history.get.length).toBeGreaterThan(0));
    expect(screen.queryByTestId('rev-package-lost')).toBeNull();
  });
});
