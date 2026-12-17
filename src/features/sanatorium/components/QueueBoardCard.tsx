// «Koridordagi navbat ekranlari»: the TVs of the corridor queue. Each is paired once with a one-time link and then
// steered from here: what it shows changes on the TV at once. Hidden when the section is switched off or the server
// does not have the screens yet.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { SANATORIUM_QUEUE_BOARD, SANATORIUM_QUEUE_SCREEN, SANATORIUM_QUEUE_SCREEN_LINK, SANATORIUM_QUEUE_SCREENS } from '@/api/urls';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Chip, Segmented, Sheet, Text } from '@/ui';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { sanKeys } from '../api/queries';
import { shareText } from '../simple/components/RouteSheetView';
import { useSingleFlight } from '../simple/useSingleFlight';
import { isMissingEndpoint } from '../simple/utils';
import { useSanFeatures } from '../utils/features';
import { queueBoardUrl } from '../utils/guests';
import { fmtDateTime, sanErrorMessage } from '../utils/sanatorium';
import { useSanReadOnly } from './common';
import { ErrorLine, SwitchRow } from './forms';

type Shown = { name: string; lang: 'uz' | 'ru'; names: 'short' | 'full'; eta: boolean; /** Empty = every doctor. */ doctor_ids: number[] };
export type QueueScreen = Shown & { id: number; paired: boolean; online: boolean; paired_at: string | null; last_seen_at: string | null; /** Null once a TV has used it. */ pair_code: string | null };
type BoardDoctor = { id: number; full_name: string; cabinet: string | null; specialty: string | null };
export type QueueBoard = { screens: QueueScreen[]; doctors: BoardDoctor[] };

const NAME_MAX = 100;
const quiet = { skipErrorToast: true };
const KEY = [...sanKeys.all, 'queue-board'] as const;
export const queueBoardQuery = (enabled = true) =>
  queryOptions({
    queryKey: KEY,
    queryFn: async (): Promise<QueueBoard | null> => {
      try {
        const d = (await apiClient.get<QueueBoard>(SANATORIUM_QUEUE_BOARD)).data;
        return Array.isArray(d?.screens) ? d : null;
      } catch (e) {
        if (isMissingEndpoint(e)) return null;
        throw e;
      }
    },
    // A TV that has just opened the link shows up here by itself.
    refetchInterval: (q) => (q.state.data ? 10_000 : false),
    enabled, retry: false, meta: quiet,
  });

/** Every write answers with the whole list. */
type Change = { add: Shown } | { edit: Shown; id: number } | { link: number } | { drop: number };
const send = (c: Change): Promise<QueueBoard> =>
  ('add' in c ? apiClient.post<QueueBoard>(SANATORIUM_QUEUE_SCREENS, c.add)
    : 'edit' in c ? apiClient.put<QueueBoard>(SANATORIUM_QUEUE_SCREEN(c.id), c.edit)
      : 'link' in c ? apiClient.post<QueueBoard>(SANATORIUM_QUEUE_SCREEN_LINK(c.link))
        : apiClient.delete<QueueBoard>(SANATORIUM_QUEUE_SCREEN(c.drop))).then((r) => r.data);
function useBoardWrite() {
  const qc = useQueryClient();
  return useMutation({
    meta: quiet, networkMode: 'always', mutationFn: send,
    // A read that started before the write must not bring the old list back.
    onMutate: () => qc.cancelQueries({ queryKey: KEY }),
    onSuccess: (d) => { if (Array.isArray(d?.screens)) qc.setQueryData(KEY, d); else void qc.invalidateQueries({ queryKey: KEY }); },
  });
}

export function QueueBoardCard() {
  const { t } = useTranslation();
  const readOnly = useSanReadOnly();
  const on = useSanFeatures().on('queue_board');
  const b = useQuery(queueBoardQuery(on)).data;
  const [form, setForm] = useState<QueueScreen | 'new' | null>(null);
  if (!on || !b) return null;
  return (
    <Card title={t('sanTurn.board.title')} testID="queue-board">
      <View style={styles.stack}>
        <Text variant="caption" tone="muted">{t('sanTurn.board.lead')}</Text>
        {b.screens.length === 0 && <Text variant="body" tone="muted" testID="board-empty">{t('sanTurn.board.empty')}</Text>}
        {b.screens.map((s) => <ScreenRow key={s.id} s={s} doctors={b.doctors} readOnly={readOnly} onEdit={() => setForm(s)} />)}
        {!readOnly && <Button testID="board-add" label={t('sanTurn.board.add')} icon="plus" variant={b.screens.length > 0 ? 'soft' : 'primary'} full onPress={() => setForm('new')} />}
      </View>
      {form && <ScreenForm s={form === 'new' ? null : form} doctors={b.doctors} onClose={() => setForm(null)} />}
    </Card>
  );
}

function ScreenRow({ s, doctors, readOnly, onEdit }: { s: QueueScreen; doctors: BoardDoctor[]; readOnly: boolean; onEdit: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const write = useBoardWrite();
  const flight = useSingleFlight();
  const run = (change: Change) =>
    flight.run(async () => {
      try {
        await write.mutateAsync(change);
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
      }
    });
  const drop = async () => {
    if (await confirm({ title: t('sanTurn.board.delTitle', { name: s.name }), message: t('sanTurn.board.delText'), confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true })) await run({ drop: s.id });
  };
  const who = doctors.filter((d) => s.doctor_ids.includes(d.id)).map((d) => d.full_name);
  const state = s.paired ? (s.online ? 'on' : 'off') : 'wait';
  const url = s.pair_code ? queueBoardUrl(s.pair_code) : null;
  return (
    <View style={[styles.screen, { borderColor: c.border }]} testID={`board-screen-${s.id}`}>
      <View style={styles.head}>
        <Text variant="heading" style={styles.flex}>{s.name}</Text>
        <Badge label={t(`sanTurn.board.${state}`)} tone={state === 'on' ? 'success' : state === 'off' ? 'danger' : 'neutral'} testID={`board-state-${s.id}`} />
      </View>
      <Text variant="caption" tone="muted">{[s.doctor_ids.length === 0 ? t('sanTurn.board.allDoctors') : who.join(', '), s.lang === 'ru' ? 'Русский' : 'O‘zbekcha'].filter(Boolean).join(' · ')}</Text>
      {state === 'off' && !!s.last_seen_at && <Text variant="caption" tone="muted">{t('sanTurn.board.seen', { at: fmtDateTime(s.last_seen_at) })}</Text>}
      {/* The link pairs whoever opens it first, so a view-only account does not see it. */}
      {!readOnly && !!url && (
        <>
          <Text variant="label">{t('sanTurn.board.link')}</Text>
          <Text variant="body" selectable testID={`board-url-${s.id}`}>{url}</Text>
          <Text variant="caption" tone="muted">{t('sanTurn.board.linkHint')}</Text>
          <Button testID={`board-share-${s.id}`} label={t('sanTurn.board.share')} size="sm" onPress={() => void shareText(url, t('sanTurn.board.copied'))} />
        </>
      )}
      {!readOnly && (
        <>
          <View style={styles.actions}>
            <Button testID={`board-edit-${s.id}`} label={t('common.edit')} icon="edit" variant="soft" size="sm" onPress={onEdit} />
            {!url && <Button testID={`board-link-${s.id}`} label={t('sanTurn.board.newLink')} variant="soft" size="sm" loading={flight.pending} onPress={() => void run({ link: s.id })} />}
            <Button testID={`board-del-${s.id}`} label={t('common.delete')} variant="dangerGhost" size="sm" disabled={flight.pending} onPress={() => void drop()} />
          </View>
          {!url && <Text variant="caption" tone="muted">{t('sanTurn.board.newLinkHint')}</Text>}
        </>
      )}
    </View>
  );
}

/** Mounted per opening, so it starts from the screen as it is now. */
function ScreenForm({ s, doctors, onClose }: { s: QueueScreen | null; doctors: BoardDoctor[]; onClose: () => void }) {
  const { t } = useTranslation();
  const write = useBoardWrite();
  const flight = useSingleFlight();
  const [d, setD] = useState<Shown>({ name: s?.name ?? '', lang: s?.lang ?? 'uz', names: s?.names ?? 'short', eta: s?.eta ?? true, doctor_ids: s?.doctor_ids ?? [] });
  const [error, setError] = useState<string | null>(null);
  const set = (x: Partial<Shown>) => setD((v) => ({ ...v, ...x }));
  const toggle = (id: number) => set({ doctor_ids: d.doctor_ids.includes(id) ? d.doctor_ids.filter((i) => i !== id) : [...d.doctor_ids, id] });
  const save = () =>
    flight.run(async () => {
      const body = { ...d, name: d.name.trim() };
      try {
        await write.mutateAsync(s ? { edit: body, id: s.id } : { add: body });
        toast.success(t('sanatorium.saved'));
        onClose();
      } catch (e) {
        setError(sanErrorMessage(e, t('errors.generic')));
      }
    });
  return (
    <Sheet visible onClose={onClose} title={t(s ? 'sanTurn.board.edit' : 'sanTurn.board.add')} scroll>
      <View style={styles.form} testID="board-form">
        <FormInput label={t('sanTurn.board.name')} value={d.name} onChangeText={(name) => set({ name })} placeholder={t('sanTurn.board.namePlaceholder')} maxLength={NAME_MAX} testID="board-name" />
        <Text variant="label">{t('sanTurn.board.doctors')}</Text>
        {doctors.length === 0 ? <Text variant="caption" tone="muted">{t('sanTurn.board.noDoctors')}</Text> : (
          <View style={styles.wrap}>
            {doctors.map((x) => <Chip key={x.id} testID={`board-doctor-${x.id}`} label={[x.full_name, x.specialty, x.cabinet].filter(Boolean).join(' · ')} selected={d.doctor_ids.includes(x.id)} onPress={() => toggle(x.id)} />)}
          </View>
        )}
        <Text variant="caption" tone="muted">{t('sanTurn.board.doctorsHint')}</Text>
        <Text variant="label">{t('sanTurn.board.lang')}</Text>
        <Segmented testID="board-lang" value={d.lang} onChange={(lang) => set({ lang })} options={[{ value: 'uz', label: 'O‘zbekcha' }, { value: 'ru', label: 'Русский' }]} />
        <Text variant="label">{t('sanTurn.board.names')}</Text>
        <Segmented testID="board-names" value={d.names} onChange={(names) => set({ names })} options={[{ value: 'short', label: t('sanTurn.board.short') }, { value: 'full', label: t('sanTurn.board.full') }]} />
        <Text variant="caption" tone="muted">{t('sanTurn.board.namesHint')}</Text>
        <SwitchRow label={t('sanTurn.board.eta')} value={d.eta} onChange={(eta) => set({ eta })} testID="board-eta" />
        <Text variant="caption" tone="muted">{t('sanTurn.board.etaHint')}</Text>
        <ErrorLine message={error} testID="board-error" />
        <Button testID="board-save" label={t('common.save')} full disabled={!d.name.trim()} loading={flight.pending} onPress={() => void save()} />
        {!!s?.paired && <Text variant="caption" tone="muted">{t('sanTurn.board.saveHint')}</Text>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  form: { gap: 8, paddingBottom: 8 },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  screen: { borderWidth: 1, borderRadius: radii.lg, padding: 12, gap: 6 },
});
