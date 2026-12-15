// Today's visit list stays on the device (one copy, see `lib/unsent`), so the desk opens without a connection.
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { listUnsent, putUnsent } from '@/lib/unsent';
import { appointmentsQuery } from '../api/queries';
import type { Appointment } from '../types';

const KEY = 'sanatorium|desk';
type Saved = { day: string; rows: Appointment[] };

export function useDeskCache(today: string, rows: Appointment[] | undefined, updatedAt: number): void {
  const qc = useQueryClient();
  useEffect(() => {
    void listUnsent('cache', KEY).then(([x]) => {
      const saved = x?.value as Saved | undefined;
      const { queryKey } = appointmentsQuery(today, true);
      if (x && saved?.day === today && qc.getQueryData(queryKey) === undefined) qc.setQueryData(queryKey, saved.rows, { updatedAt: x.at });
    });
  }, [qc, today]);
  useEffect(() => {
    if (rows) void putUnsent({ id: KEY, kind: 'cache', key: KEY, at: updatedAt, value: { day: today, rows } satisfies Saved });
    // `updatedAt` moves with every poll; the copy is written only when the list itself has changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, today]);
}
