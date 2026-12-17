// What a specialist does with the line of treatments: calls the next guest in, sends on whoever did not come, takes
// today's «Kelmadi» back. The same words and questions as in the doctor's own queue.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useCallTreat, usePostponeTreat, useRestoreTreat, type TreatRef } from '../api/care2';
import { sanKeys } from '../api/queries';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { TreatCall } from '../types2';
import { callToast, movedText } from '../utils/queueCall';
import { sanErrorMessage } from '../utils/sanatorium';
import type { Treat } from '../utils/treatLine';

const keyOf = (x: TreatRef) => `${x.kind}-${x.id}`;

export function useTreatLine(list: Treat[]) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const call = useCallTreat();
  const later = usePostponeTreat();
  const back = useRestoreTreat();
  const flight = useSingleFlight();
  const [busy, setBusy] = useState<string | null>(null);
  const guarded = (x: TreatRef, fn: () => Promise<void>) =>
    flight.run(async () => {
      setBusy(keyOf(x));
      try {
        await fn();
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
        // A refusal means that this list is old: a colleague called or served the guest meanwhile.
        void qc.invalidateQueries({ queryKey: sanKeys.all });
      } finally {
        setBusy(null);
      }
    });
  const sendOn = (x: TreatRef, name: string) =>
    guarded(x, async () => {
      const was = list.find((y) => keyOf(y) === keyOf(x));
      const r = await later.mutateAsync({ kind: x.kind, id: x.id });
      toast.info(movedText({ name, has_time: r.has_time, scheduled_at: r.scheduled_at }, t, was?.at ? { scheduled_at: was.at, has_time: true } : undefined), 6000);
    });
  const ring = async (x: Treat) => {
    const got: { r?: TreatCall } = {};
    await guarded(x, async () => {
      got.r = await call.mutateAsync({ kind: x.kind, id: x.id });
      toast.info(t(`sanDay.call.toast.${callToast(got.r)}`));
    });
    // The server names only those whose turn was before this one: a specialist who is behind makes nobody late.
    for (const a of got.r?.absent ?? []) {
      const away = await confirm({ title: t('sanTurn.visit.absentTitle', { name: a.name }), message: t('sanTurn.treat.absentText'), confirmLabel: t('sanTurn.visit.postpone'), cancelLabel: t('sanTurn.visit.came') });
      if (away) await sendOn(a, a.name);
    }
  };
  const bringBack = (x: TreatRef) =>
    guarded(x, async () => {
      await back.mutateAsync({ kind: x.kind, id: x.id });
      toast.success(t('sanTurn.visit.restored'));
    });
  return { ring, sendOn, bringBack, isBusy: (x: TreatRef) => busy === keyOf(x), anyBusy: busy !== null };
}
export type TreatLine = ReturnType<typeof useTreatLine>;
