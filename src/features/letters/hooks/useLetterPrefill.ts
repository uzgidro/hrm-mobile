// New letter: the branch's standard signers, else the ones used last time
// (web CreateLetterModal «prefill»).
import { useState, type Dispatch, type SetStateAction } from 'react';
import { useQuery } from '@tanstack/react-query';
import { isPrefilled, prefillValue } from '@/lib/prefill';
import { letterPrefillQuery, type LetterPrefill } from '../api/queries';

interface Auto {
  addressee?: number | null;
  agreers?: number[];
  leaders?: number[];
}

export function useLetterPrefill(args: {
  enabled: boolean;
  branchId: number | null | undefined;
  letterType: string | null;
  /** Candidate ids of the pickers: a default outside them would be sent without being shown. */
  addresseeIds: number[];
  agreerIds: number[];
  leaderIds: number[];
  mainSignerId: number | null;
  setMainSignerId: Dispatch<SetStateAction<number | null>>;
  agreers: number[];
  setAgreers: Dispatch<SetStateAction<number[]>>;
  leaders: number[];
  setLeaders: Dispatch<SetStateAction<number[]>>;
}) {
  const { letterType, mainSignerId, agreers, leaders } = args;
  const isTrip = letterType === 'business_trip';
  const [auto, setAuto] = useState<Auto>({});
  const [applied, setApplied] = useState<LetterPrefill | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const on = args.enabled && !!letterType && dismissed !== letterType;
  const { data } = useQuery(letterPrefillQuery(args.branchId, letterType, on));
  const ready = isTrip ? args.leaderIds.length > 0 : args.addresseeIds.length > 0 && args.agreerIds.length > 0;
  const answer =
    on && ready && data && data.letter_type === letterType && data.organization_branch_id === args.branchId ? data : null;

  // Applied while rendering (React «adjust state when data changes»), once per answer.
  if (answer && applied !== answer) {
    setApplied(answer);
    const who = answer.addressee_employee_id;
    if (isTrip) {
      const next = who && args.leaderIds.includes(who) ? [who] : [];
      const lead = prefillValue(leaders, auto.leaders, next);
      args.setLeaders(lead.value);
      setAuto({ ...auto, leaders: lead.auto });
    } else {
      const addressee = prefillValue(mainSignerId, auto.addressee, who && args.addresseeIds.includes(who) ? who : null);
      const agree = prefillValue(
        agreers,
        auto.agreers,
        answer.agreement_employee_ids.filter((id) => id !== addressee.value && args.agreerIds.includes(id)),
      );
      args.setMainSignerId(addressee.value);
      args.setAgreers(agree.value);
      setAuto({ ...auto, addressee: addressee.auto, agreers: agree.auto });
    }
  }

  const prefilled =
    args.enabled &&
    (isTrip
      ? isPrefilled(leaders, auto.leaders)
      : isPrefilled(mainSignerId, auto.addressee) || isPrefilled(agreers, auto.agreers));

  return {
    prefilled,
    source: applied?.source ?? null,
    clear() {
      if (isTrip) {
        if (isPrefilled(leaders, auto.leaders)) args.setLeaders([]);
      } else {
        if (isPrefilled(mainSignerId, auto.addressee)) args.setMainSignerId(null);
        if (isPrefilled(agreers, auto.agreers)) args.setAgreers([]);
      }
      setAuto({});
      setDismissed(letterType);
    },
  };
}
