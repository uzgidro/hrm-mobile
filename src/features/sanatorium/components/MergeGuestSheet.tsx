// Registrar: merge this card with another one. The pair keeps ONE card (this one by default); the other card's
// stays, appointments, procedures and history move to it and it is deleted.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Button, Card, ListRow, SearchField, Segmented, Sheet, Text } from '@/ui';
import { useMergeGuests } from '../api/mutations';
import { guestsQuery } from '../api/queries';
import { useSingleFlight } from '../simple/useSingleFlight';
import { fmtDate, sanErrorMessage } from '../utils/sanatorium';
import { mergePlan } from '../utils/guestsAudit';
import { ErrorLine } from './forms';

export function MergeGuestSheet({ guest, onClose }: { guest: { id: number; full_name: string } | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!guest} onClose={onClose} title={t('sanatorium.merge.title')} scroll>
      {guest && <MergeForm key={guest.id} guest={guest} onClose={onClose} />}
    </Sheet>
  );
}

function MergeForm({ guest, onClose }: { guest: { id: number; full_name: string }; onClose: () => void }) {
  const { t } = useTranslation();
  const merge = useMergeGuests();
  const flight = useSingleFlight();
  const [term, setTerm] = useState('');
  const q = useQuery(guestsQuery(useDebouncedValue(term)));
  const [picked, setPicked] = useState<{ id: number; full_name: string; birth_date?: string | null } | null>(null);
  const [keep, setKeep] = useState<'this' | 'picked'>('this');
  const [error, setError] = useState<string | null>(null);
  const rows = (q.data ?? []).filter((g) => g.id !== guest.id).slice(0, 8);

  const submit = async () => {
    if (!picked) return;
    const plan = mergePlan(guest.id, picked.id, keep);
    const ok = await confirm({
      title: t('sanatorium.merge.title'),
      message: `${t('sanatorium.merge.warn')}\n\n${keep === 'this' ? guest.full_name : picked.full_name}`,
      confirmLabel: t('sanatorium.merge.confirm'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await merge.mutateAsync({ id: plan.fromId, into_id: plan.intoId });
      toast.success(t('sanatorium.merge.done'));
      onClose();
      // The kept card is the one to look at; from this page it is already open.
      if (plan.intoId !== guest.id) router.replace({ pathname: '/sanatorium-guest', params: { id: String(plan.intoId) } });
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form} testID="merge-sheet">
      <Text variant="body" weight="600">{guest.full_name}</Text>
      {picked ? (
        <Card testID="merge-picked">
          <Text variant="body" weight="600">{picked.full_name}</Text>
          {!!picked.birth_date && <Text variant="caption" tone="muted">{fmtDate(picked.birth_date)}</Text>}
          <Button label={t('sanatorium.merge.change')} variant="link" size="sm" onPress={() => { setPicked(null); setError(null); }} />
        </Card>
      ) : (
        <>
          <SearchField testID="merge-search" value={term} onChangeText={setTerm} placeholder={t('sanatorium.guestSearch')} />
          {rows.map((g) => (
            <ListRow key={g.id} testID={`merge-row-${g.id}`} title={g.full_name} subtitle={[g.birth_date ? fmtDate(g.birth_date) : null, g.phone].filter(Boolean).join(' · ')} chevron onPress={() => setPicked(g)} />
          ))}
        </>
      )}
      {picked && (
        <Segmented
          testID="merge-keep"
          value={keep}
          onChange={setKeep}
          options={[{ value: 'this', label: t('sanatorium.merge.keepThis') }, { value: 'picked', label: t('sanatorium.merge.keepPicked') }]}
        />
      )}
      <Text variant="caption" tone="muted">{t('sanatorium.merge.warn')}</Text>
      <ErrorLine message={error} testID="merge-error" />
      <Button testID="merge-save" label={t('sanatorium.merge.confirm')} variant="danger" full disabled={!picked} loading={merge.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({ form: { gap: 8, paddingBottom: 8 } });
