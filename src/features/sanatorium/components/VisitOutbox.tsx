// Sends the visits that the doctor finished without a connection. Mounted once in the root layout: the
// doctor may be on any screen when the connection returns. Finishing the same visit twice is harmless
// for the server (it only writes the same text again).
import { useRef, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { isTemporary, putUnsent, removeUnsent, useRetry, useUnsent, type Unsent } from '@/lib/unsent';
import { finishAppointment } from '../api/mutations';
import { sanKeys } from '../api/queries';
import { sanErrorMessage } from '../utils/sanatorium';
import { finishBody } from '../utils/staffParity';

export const VISIT_DRAFT = 'sanatorium|visit:';
export interface VisitText { complaint: string; diagnosis: string; recommendation: string }

export function VisitOutbox() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const ready = useUnsent('draft', VISIT_DRAFT).filter((x) => x.ready);
  const busy = useRef(false);

  const one = async (x: Unsent) => {
    try {
      await finishAppointment({ id: Number(x.key.slice(VISIT_DRAFT.length)), ...finishBody(x.value as VisitText) });
    } catch (e) {
      if (isTemporary(e)) return;
      // The server has refused it: the text stays as a draft, the doctor decides.
      await putUnsent({ ...x, ready: false });
      toast.error(`${x.title ?? ''}: ${sanErrorMessage(e, t('errors.generic'))}`);
      return;
    }
    await removeUnsent(x.id);
    toast.success(t('sanDay.offline.sent', { name: x.title ?? '' }));
    void qc.invalidateQueries({ queryKey: sanKeys.all });
  };
  const send = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      for (const x of ready) await one(x);
    } finally {
      busy.current = false;
    }
  };
  useRetry(ready.length > 0, () => void send());
  // Left from before: after a restart the connection may be back already.
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || ready.length === 0) return;
    first.current = false;
    void send();
  });
  return null;
}
