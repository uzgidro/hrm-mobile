// A returning guest's allergies on file go into the wizard once, unless something was typed already.
import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { medicalHistoryQuery } from '../../api/care2';
import type { WizMember, WizState } from './state';
import type { StepSet } from './StepWho';

/**
 * From then on the review shows them and the server knows that they were seen. Text typed before the file arrived
 * is only added (no `allergiesSeen`, so the server merges instead of replacing).
 */
export function useAllergiesOnFile(m: WizMember, s: WizState, set: StepSet) {
  const file = useQuery(medicalHistoryQuery(m.guest_id ?? 0, !!m.guest_id && m.locked && s.source !== 'stay'));
  const text = file.data?.allergies?.trim();
  const untouched = s.allergies[m.key] === undefined;
  useEffect(() => {
    if (text && untouched) set({ allergies: { ...s.allergies, [m.key]: text }, allergiesSeen: { ...s.allergiesSeen, [m.key]: text } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, untouched, m.key, s.allergies]);
}
