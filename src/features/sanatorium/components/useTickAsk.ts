// One session done, with the «already done today, one more?» question: the server answers 409 `already_done_today`
// (param `at`), the user decides, and the same call goes again with `again: true`. Shared by the card scan and the
// nurse's «+1 seans» (no absolute counts are ever sent).
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { confirm } from '@/lib/confirm';
import { useTickProcedure } from '../api/care2';
import type { ScanItem } from '../types2';
import { fmtTime, sanErrorInfo } from '../utils/sanatorium';

export type TickResult = { state: 'ok'; item: ScanItem } | { state: 'declined' } | { state: 'error'; error: unknown };

export function useTickAsk() {
  const { t } = useTranslation();
  const tick = useTickProcedure();
  const run = useCallback(
    async (item: { id: number; name: string }, code?: string): Promise<TickResult> => {
      let again = false;
      for (let n = 0; n < 2; n += 1) {
        try {
          return { state: 'ok', item: await tick.mutateAsync({ id: item.id, ...(code ? { code } : {}), ...(again ? { again: true } : {}) }) };
        } catch (e) {
          const info = sanErrorInfo(e);
          if (info.code !== 'already_done_today' || again) return { state: 'error', error: e };
          const at = typeof info.params.at === 'string' ? fmtTime(info.params.at) : null;
          const yes = await confirm({ title: at ? t('sanDay.card.againAt', { time: at }) : t('sanDay.card.againAsk'), message: item.name, confirmLabel: t('sanDay.card.againYes'), cancelLabel: t('common.cancel') });
          if (!yes) return { state: 'declined' };
          again = true;
        }
      }
      return { state: 'declined' };
    },
    [tick, t],
  );
  return { run, isPending: tick.isPending };
}
