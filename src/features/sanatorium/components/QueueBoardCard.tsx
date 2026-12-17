// «Koridordagi navbat ekrani»: the link a TV in the corridor opens without signing in, and what it shows. Hidden when
// the section is switched off or the server does not have the screen yet.
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { SANATORIUM_QUEUE_BOARD, SANATORIUM_QUEUE_BOARD_KEY } from '@/api/urls';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Card, Chip, Segmented, Text } from '@/ui';
import { sanKeys } from '../api/queries';
import { shareText } from '../simple/components/RouteSheetView';
import { isMissingEndpoint } from '../simple/utils';
import { useSanFeatures } from '../utils/features';
import { queueBoardUrl } from '../utils/guests';
import { sanErrorMessage } from '../utils/sanatorium';
import { useSanReadOnly } from './common';
import { SwitchRow } from './forms';

export type QueueBoard = {
  key: string | null;
  names: 'short' | 'full';
  eta: boolean;
  doctors: { id: number; full_name: string; cabinet: string | null; specialty: string | null }[];
};
const quiet = { skipErrorToast: true };
const KEY = [...sanKeys.all, 'queue-board'] as const;
export const queueBoardQuery = (enabled = true) =>
  queryOptions({
    queryKey: KEY,
    queryFn: async (): Promise<QueueBoard | null> => {
      try {
        return (await apiClient.get<QueueBoard>(SANATORIUM_QUEUE_BOARD)).data ?? null;
      } catch (e) {
        if (isMissingEndpoint(e)) return null;
        throw e;
      }
    },
    enabled, retry: false, staleTime: 60_000, meta: quiet,
  });

type Change = { names?: 'short' | 'full'; eta?: boolean } | 'make' | 'drop';
/** Every write answers with the whole settings. */
const send = (c: Change): Promise<QueueBoard> =>
  (c === 'make' ? apiClient.post<QueueBoard>(SANATORIUM_QUEUE_BOARD_KEY) : c === 'drop' ? apiClient.delete<QueueBoard>(SANATORIUM_QUEUE_BOARD_KEY) : apiClient.put<QueueBoard>(SANATORIUM_QUEUE_BOARD, c)).then((r) => r.data);

export function QueueBoardCard() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const readOnly = useSanReadOnly();
  const on = useSanFeatures().on('queue_board');
  const q = useQuery(queueBoardQuery(on));
  const save = useMutation({ meta: quiet, networkMode: 'always', mutationFn: send, onSuccess: (d) => qc.setQueryData(KEY, d) });
  const [picked, setPicked] = useState<number[]>([]);
  const [lang, setLang] = useState<'uz' | 'ru'>('uz');
  const b = q.data;
  if (!on || !b) return null;
  const url = b.key ? queueBoardUrl(b.key, picked, lang) : '';

  const change = async (c: Change) => {
    try {
      await save.mutateAsync(c);
      toast.success(t('sanatorium.saved'));
    } catch (e) {
      toast.error(sanErrorMessage(e, t('errors.generic')));
    }
  };
  const replace = async () => {
    if (await confirm({ title: t('sanTurn.board.replaceTitle'), message: t('sanTurn.board.replaceText'), confirmLabel: t('sanTurn.board.replace'), cancelLabel: t('common.cancel') })) await change('make');
  };
  const off = async () => {
    if (await confirm({ title: t('sanTurn.board.offTitle'), message: t('sanTurn.board.offText'), confirmLabel: t('sanTurn.board.off'), cancelLabel: t('common.cancel'), destructive: true })) await change('drop');
  };

  return (
    <Card title={t('sanTurn.board.title')} testID="queue-board">
      <View style={styles.stack}>
        <Text variant="caption" tone="muted">{t('sanTurn.board.lead')}</Text>
        {!b.key && !readOnly && <Button testID="board-make" label={t('sanTurn.board.make')} icon="plus" full loading={save.isPending} onPress={() => void change('make')} />}
        {!!b.key && (
          <>
            <Text variant="label">{t('sanTurn.board.doctors')}</Text>
            {b.doctors.length === 0 ? <Text variant="caption" tone="muted">{t('sanTurn.board.noDoctors')}</Text> : (
              <View style={styles.wrap}>
                {b.doctors.map((d) => (
                  <Chip
                    key={d.id} testID={`board-doctor-${d.id}`} label={[d.full_name, d.specialty, d.cabinet].filter(Boolean).join(' · ')} selected={picked.includes(d.id)}
                    onPress={() => setPicked((x) => (x.includes(d.id) ? x.filter((i) => i !== d.id) : [...x, d.id]))}
                  />
                ))}
              </View>
            )}
            <Text variant="caption" tone="muted">{t('sanTurn.board.doctorsHint')}</Text>
            <Text variant="label">{t('sanTurn.board.lang')}</Text>
            <Segmented testID="board-lang" value={lang} onChange={setLang} options={[{ value: 'uz', label: 'O‘zbekcha' }, { value: 'ru', label: 'Русский' }]} />
            <Text variant="label">{t('sanTurn.board.link')}</Text>
            <Text variant="body" selectable testID="board-url">{url}</Text>
            <Text variant="caption" tone="muted">{t('sanTurn.board.linkHint')}</Text>
            <Button testID="board-share" label={t('sanTurn.board.share')} full onPress={() => void shareText(url, t('sanTurn.board.copied'))} />
            <Button testID="board-open" label={t('sanTurn.board.open')} variant="soft" full onPress={() => void Linking.openURL(url).catch(() => {})} />
            {!readOnly && (
              <>
                <Text variant="label" style={styles.gap}>{t('sanTurn.board.names')}</Text>
                <Segmented
                  testID="board-names" value={b.names} onChange={(names) => { if (names !== b.names) void change({ names }); }}
                  options={[{ value: 'short', label: t('sanTurn.board.short') }, { value: 'full', label: t('sanTurn.board.full') }]}
                />
                <Text variant="caption" tone="muted">{t('sanTurn.board.namesHint')}</Text>
                <SwitchRow label={t('sanTurn.board.eta')} value={b.eta} disabled={save.isPending} onChange={(eta) => void change({ eta })} testID="board-eta" />
                <Text variant="caption" tone="muted">{t('sanTurn.board.etaHint')}</Text>
                <Button testID="board-replace" label={t('sanTurn.board.replace')} variant="soft" full disabled={save.isPending} onPress={() => void replace()} />
                <Button testID="board-off" label={t('sanTurn.board.off')} variant="dangerGhost" full disabled={save.isPending} onPress={() => void off()} />
              </>
            )}
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ stack: { gap: 8 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, gap: { marginTop: 8 } });
