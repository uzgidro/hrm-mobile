// «Xulosalar»: the final conclusions about guests. The registrar and the chairman read them; only the management
// role («Rahbariyat», view-only otherwise) gets the write button.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { sanKeys } from '../api/queries';
import { useTranslation } from 'react-i18next';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, Chip, EmptyState, PageHeader, Screen, SearchField, Segmented, Sheet, Text } from '@/ui';
import { conclusionsQuery, useSaveConclusion } from '../api/care2';
import { Denied, PagedBlock, useSanAccess } from '../components/common';
import { MoreText } from '../components/MoreText';
import { CONCLUSION_RESULTS, type ConclusionResult, type ConclusionRow } from '../types2';
import { fmtDate, isSanManager, sanErrorInfo, sanErrorMessage } from '../utils/sanatorium';
import { isMissingEndpoint } from '../simple/utils';
import { useSingleFlight } from '../simple/useSingleFlight';

export const CONC_MIN = 3;
export const CONC_MAX = 4000;
const TONE = { better: 'success', same: 'neutral', worse: 'danger' } as const;

export default function ConclusionsScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('registrar', 'manager');
  const user = useAuthStore((s) => s.user);
  const canWrite = isSanManager(user);
  const [seg, setSeg] = useState<'waiting' | 'done'>('waiting');
  const [term, setTerm] = useState('');
  const text = useDebouncedValue(term);
  const q = useInfiniteQuery(conclusionsQuery(seg, text, allowed));
  const [edit, setEdit] = useState<ConclusionRow | null>(null);
  if (!allowed) return <Denied />;
  const missing = q.isError && isMissingEndpoint(q.error);
  return (
    <Screen refreshing={q.isRefetching} gap={10} onRefresh={() => void q.refetch()} testID="sanatorium-conclusions-screen">
      <PageHeader title={t('sanDay.conc.title')} subtitle={canWrite ? t('sanDay.conc.subtitle') : t('sanDay.conc.subtitleView')} />
      <Segmented
        testID="conc-seg"
        value={seg}
        onChange={setSeg}
        options={[{ value: 'waiting', label: t('sanDay.conc.waiting') }, { value: 'done', label: t('sanDay.conc.done') }]}
      />
      <SearchField testID="conc-search" value={term} onChangeText={setTerm} placeholder={t('sanDay.conc.search')} />
      {missing ? (
        <EmptyState title={t('sanDay.conc.unavailable')} />
      ) : (
        <PagedBlock query={q}>
          {(items) =>
            items.length === 0 ? (
              seg === 'waiting' ? <EmptyState title={t('sanDay.conc.noWaiting')} message={t('sanDay.conc.noWaitingHint')} /> : <EmptyState title={t('sanDay.conc.noDone')} />
            ) : (
              <View style={styles.stack}>
                {items.map((r) => <ConclusionCard key={r.stay_id} r={r} canWrite={canWrite} onWrite={() => setEdit(r)} />)}
              </View>
            )
          }
        </PagedBlock>
      )}
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit ? `${t('sanDay.conc.one')}: ${edit.full_name}` : undefined} scroll>
        {edit && <ConclusionForm key={edit.stay_id} row={edit} onClose={() => setEdit(null)} />}
      </Sheet>
    </Screen>
  );
}

function ConclusionCard({ r, canWrite, onWrite }: { r: ConclusionRow; canWrite: boolean; onWrite: () => void }) {
  const { t } = useTranslation();
  return (
    <Card testID={`conc-${r.stay_id}`}>
      <Text variant="heading">{r.full_name}</Text>
      <Text variant="caption" tone="muted">{[fmtDate(r.from) + ' — ' + fmtDate(r.to), r.room_number, r.doctor].filter(Boolean).join(' · ')}</Text>
      {!!r.complaint && <MoreText label={t('sanDay.hist.complaint')} text={r.complaint} variant="body" />}
      {!!r.conditions && <MoreText label={t('sanDay.hist.conditions')} text={r.conditions} variant="body" />}
      {r.visits.map((v, i) => (
        <MoreText key={i} text={[v.specialty, v.doctor, v.diagnosis, v.recommendation].filter(Boolean).join(' · ')} variant="body" tone="muted" />
      ))}
      {r.procedures.map((p, i) => (
        <Text key={i} variant="caption" tone="muted">{p.name} · {t('sanDay.hist.sessions', { done: p.sessions_done, total: p.sessions_total })}</Text>
      ))}
      {r.rating != null && <Badge label={t('sanDay.conc.rating', { n: r.rating })} tone="info" />}
      {!!r.early_leave_reason && <Text variant="caption" tone="muted">{t('sanDay.conc.earlyLeave', { reason: r.early_leave_reason })}</Text>}
      {!!r.conclusion && (
        <View style={styles.concl} testID={`conc-text-${r.stay_id}`}>
          <Badge label={t(`sanDay.conc.${r.conclusion.result}`)} tone={TONE[r.conclusion.result]} />
          <MoreText text={r.conclusion.text} lines={3} variant="body" />
          {r.conclusion.guest_visible === false && <Text variant="caption" tone="muted">{t('sanDay.conc.textHint')}</Text>}
          {!!r.conclusion.author && <Text variant="caption" tone="subtle">{r.conclusion.author}</Text>}
        </View>
      )}
      {canWrite && (
        <Button testID={`conc-write-${r.stay_id}`} label={r.conclusion ? t('sanDay.conc.change') : t('sanDay.conc.write')} variant={r.conclusion ? 'soft' : 'primary'} size="sm" icon="edit" onPress={onWrite} style={styles.write} />
      )}
    </Card>
  );
}

function ConclusionForm({ row, onClose }: { row: ConclusionRow; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(row.stay_id);
  const save = useSaveConclusion();
  const qc = useQueryClient();
  const flight = useSingleFlight();
  const [result, setResult] = useState<ConclusionResult | null>(row.conclusion?.result ?? null);
  const [text, setText] = useState(row.conclusion?.text ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (!result) return setError(t('sanDay.conc.pickResult'));
    if (text.trim().length < CONC_MIN) return setError(t('sanDay.conc.textShort'));
    try {
      await save.mutateAsync({ stayId: row.stay_id, result, text: text.trim(), seenAt: row.conclusion?.at ?? null });
      toast.success(t('sanDay.conc.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
      // Someone else wrote meanwhile: show the fresh text behind the window.
      if (sanErrorInfo(e).code === 'conclusion_changed') void qc.invalidateQueries({ queryKey: sanKeys.all });
    }
  };
  return (
    <View style={styles.stack} testID="conc-form">
      <Text variant="label" tone="muted">{t('sanDay.conc.result')}</Text>
      <View style={styles.chips}>
        {CONCLUSION_RESULTS.map((r) => (
          <Chip key={r} testID={`conc-result-${r}`} label={t(`sanDay.conc.${r}`)} tone={TONE[r]} tintSelected selected={result === r} onPress={() => { setResult(r); setError(null); }} />
        ))}
      </View>
      <MicInput speech={sp} field="text" label={t('sanDay.conc.text')} value={text} onChangeText={(v) => { setText(v); setError(null); }} multiline maxLength={CONC_MAX} testID="conc-text" />
      <Text variant="caption" tone="muted" testID="conc-hint">{t(row.guest_reads ? 'sanDay.conc.guestReads' : 'sanDay.conc.textHint')}</Text>
      {row.conclusion?.guest_visible === false && <Text variant="caption" tone="muted">{t('sanDay.conc.hiddenHint')}</Text>}
      {!!error && <Text variant="label" tone="danger" testID="conc-error">{error}</Text>}
      <Button testID="conc-save" label={t('sanDay.conc.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  write: { marginTop: 10 },
  concl: { gap: 4, marginTop: 6, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
