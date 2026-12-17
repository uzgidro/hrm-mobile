// The unfinished text of a visit. While the window is open it lives on the device (`useKeptDraft`); when the doctor
// leaves, it goes to the server, so that it waits on every device of theirs, and the local copy is removed. Without a
// connection (or on a server without drafts) the local copy stays and is sent from the doctor's desk later.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import i18n from '@/i18n';
import { toast } from '@/lib/toast';
import { dropUnsent, isTemporary, listUnsent, removeUnsent, useRetry, useUnsent, type Unsent } from '@/lib/unsent';
import { useKeptDraft } from '@/lib/useKeptDraft';
import { draftKeys, saveVisitDraft, visitDraftQuery } from '../api/drafts';
import { VISIT_DRAFT, type VisitText } from '../components/VisitOutbox';
import type { Appointment } from '../types';
import type { VisitDraftRow, VisitDraftText } from '../types2';
import { appendPhrase } from './ownLists';
import { sanErrorMessage } from './sanatorium';
import { FINISH_MAX, finishBody } from './staffParity';

const FIELDS = ['complaint', 'diagnosis', 'recommendation'] as const;
const EMPTY: VisitText = { complaint: '', diagnosis: '', recommendation: '' };
const same = (a: VisitText, b: VisitText) => JSON.stringify(finishBody(a)) === JSON.stringify(finishBody(b));

/** The server's draft goes into untouched fields; where something was typed meanwhile, both texts stay. */
export function joinDraft(initial: VisitText, now: VisitText, draft: VisitDraftText): VisitText {
  const out = { ...now };
  for (const k of FIELDS) {
    const d = draft[k] ?? '';
    out[k] = now[k] === initial[k] ? d : d ? appendPhrase(d, now[k], FINISH_MAX) : now[k];
    // Too long together: what is being typed now is never dropped.
    if (now[k] !== initial[k] && !out[k].endsWith(now[k].trim())) out[k] = now[k];
  }
  return out;
}

/** What the desk needs to show a draft kept on this device and to open its visit. */
type About = Pick<Appointment, 'guest_id' | 'room_number' | 'scheduled_at' | 'has_time'>;
export type DraftLine = About & { id: number; name: string; at: number };

/** Drafts of the server and of this device, the newest first, every visit once (the device's copy is the newer one). */
export function mergeDrafts(server: VisitDraftRow[] | null | undefined, local: Unsent[], listed: Appointment[] = []): DraftLine[] {
  const lines = new Map<number, DraftLine>();
  for (const a of server ?? []) {
    lines.set(a.id, { id: a.id, guest_id: a.guest_id, name: a.guest?.full_name ?? `#${a.guest_id}`, room_number: a.room_number, scheduled_at: a.scheduled_at, has_time: a.has_time, at: a.draft_at ? dayjs(a.draft_at).valueOf() : 0 });
  }
  for (const x of local) {
    const id = Number(x.key.slice(VISIT_DRAFT.length));
    const about = lines.get(id) ?? (x.about as About | undefined) ?? listed.find((a) => a.id === id);
    if (x.ready) lines.delete(id); // already finished, only waits for the connection
    else if (about?.guest_id) lines.set(id, { id, guest_id: about.guest_id, name: x.title ?? lines.get(id)?.name ?? `#${about.guest_id}`, room_number: about.room_number, scheduled_at: about.scheduled_at, has_time: about.has_time, at: x.at });
  }
  return [...lines.values()].sort((a, b) => b.at - a.at);
}

/** `later` = no connection; `never` = the server does not take it (an older one, or the visit is closed). */
export async function sendDraft(qc: QueryClient, id: number, value: VisitText): Promise<'ok' | 'later' | 'never'> {
  try {
    await saveVisitDraft(id, finishBody(value));
  } catch (e) {
    return isTemporary(e) ? 'later' : 'never';
  }
  // The copy on the device is not needed any more, unless something newer has been typed meanwhile.
  const key = `${VISIT_DRAFT}${id}`;
  const local = (await listUnsent('draft', key)).find((x) => x.key === key);
  if (local && !local.ready && same(local.value as VisitText, value)) await removeUnsent(local.id);
  void qc.invalidateQueries({ queryKey: draftKeys.list() });
  return 'ok';
}

/** Visits open right now: their text is still being written, so the desk behind them must not send it. */
const openVisits = new Set<number>();

/** On the desk: drafts that could not be sent when the doctor left go when the connection is back. */
export function useSendDrafts(enabled: boolean): void {
  const qc = useQueryClient();
  const left = useUnsent('draft', VISIT_DRAFT).filter((x) => !x.ready);
  const refused = useRef(new Set<string>());
  useRetry(enabled && left.length > 0, () => void (async () => {
    for (const x of left) {
      const id = Number(x.key.slice(VISIT_DRAFT.length));
      const mark = `${id}|${x.at}`;
      if (openVisits.has(id) || refused.current.has(mark)) continue;
      const r = await sendDraft(qc, id, x.value as VisitText);
      if (r === 'never') refused.current.add(mark);
      if (r === 'later') return;
    }
  })());
}

export function useVisitDraft({ appt, enabled, value, initial, setValue }: {
  appt: Appointment;
  /** Only the doctor of an open visit writes here. */
  enabled: boolean;
  value: VisitText;
  initial: VisitText;
  setValue: (v: VisitText) => void;
}) {
  const qc = useQueryClient();
  const id = appt.id;
  const about: About = { guest_id: appt.guest_id, room_number: appt.room_number, scheduled_at: appt.scheduled_at, has_time: appt.has_time };
  const kept = useKeptDraft({ key: `${VISIT_DRAFT}${id}`, title: appt.guest?.full_name, about, value, initial, restore: setValue });
  // A local draft wins. Once the form is emptied on purpose, nothing is asked any more either.
  const [cleared, setCleared] = useState(false);
  const ask = enabled && kept.looked && !kept.restored && !cleared;
  const server = useQuery(visitDraftQuery(id, ask));
  /** What lies on the server, as far as this window knows. */
  const stored = useRef<VisitText | null>(null);
  /** Finished, or waiting for the connection to be finished: nothing is a draft any more. */
  const settled = useRef(false);
  const cur = useRef({ value, initial, enabled, kept });
  useEffect(() => {
    cur.current = { value, initial, enabled, kept };
  });

  const { adopt } = kept;
  const draft = ask ? server.data?.draft : null;
  useEffect(() => {
    if (!draft || stored.current || settled.current) return;
    const now = cur.current;
    stored.current = { complaint: draft.complaint ?? '', diagnosis: draft.diagnosis ?? '', recommendation: draft.recommendation ?? '' };
    const next = joinDraft(now.initial, now.value, draft);
    adopt(next, same(next, stored.current));
  }, [draft, adopt]);

  const leave = useCallback(async () => {
    const now = cur.current;
    // Not looked yet = this window does not know what lies on the device, so it must not judge it.
    if (!now.enabled || settled.current || now.kept.ready || !now.kept.looked) return;
    if (same(now.value, now.initial) || same(now.value, EMPTY)) {
      // Erased by hand: the draft must not come back, neither from here nor from the server.
      await removeUnsent(`draft|${VISIT_DRAFT}${id}`);
      if (stored.current || now.kept.restored) await sendDraft(qc, id, EMPTY);
      return;
    }
    if (stored.current && same(now.value, stored.current)) return;
    const r = await sendDraft(qc, id, now.value);
    if (r === 'ok') toast.success(i18n.t('sanVisit.draft.saved'));
    else if ((await listUnsent('draft', `${VISIT_DRAFT}${id}`)).some((x) => x.key === `${VISIT_DRAFT}${id}`)) toast.info(i18n.t('sanVisit.draft.savedHere'));
  }, [qc, id]);
  // Back, another tab, a closed window: one and the same end.
  useEffect(() => {
    openVisits.add(id);
    return () => {
      openVisits.delete(id);
      void leave();
    };
  }, [id, leave]);

  const { drop, submit, reset } = kept;
  return {
    restored: kept.restored,
    ready: kept.ready,
    /** The visit is finished (the server forgets its draft by itself). */
    finish: async () => {
      settled.current = true;
      await drop();
    },
    /** Finished without a connection: the outbox sends it. */
    submit: async () => {
      settled.current = true;
      await submit();
    },
    /** Thrown away on purpose, here and on the server. False = the server still has it, nothing was touched. */
    remove: async (): Promise<boolean> => {
      const onServer = saveVisitDraft(id, finishBody(EMPTY));
      if (stored.current) {
        try {
          await onServer;
        } catch (e) {
          toast.error(sanErrorMessage(e, i18n.t('errors.generic')));
          return false;
        }
      } else {
        // Nothing is known to lie there (an older server, no connection): the doctor does not wait for the answer.
        void onServer.catch(() => undefined);
      }
      stored.current = null;
      setCleared(true);
      await reset();
      await dropUnsent('clip', `${VISIT_DRAFT}${id}|`);
      setValue(initial);
      void qc.invalidateQueries({ queryKey: draftKeys.list() });
      return true;
    },
  };
}
