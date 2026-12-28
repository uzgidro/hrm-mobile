// Families: list, create / rename, add a guest as a member (with the relation), remove a member.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Button, Card, EmptyState, ErrorState, ListRow, LoadingView, SearchField, Sheet, Text } from '@/ui';
import { useAddFamilyMember, useRemoveFamilyMember, useSaveFamily } from '../api/mutations';
import { familiesList } from '../api/queries';
import { useOffsetList } from '../api/useOffsetList';
import { RELATIONS, type Family } from '../types';
import { LIMITS, clip } from '../utils/guests';
import { sanErrorMessage } from '../utils/sanatorium';
import { useSanReadOnly } from './common';
import { ChoiceField, ErrorLine, optNull } from './forms';
import { GuestResults } from './GuestResults';
import { useSingleFlight } from '../simple/useSingleFlight';

export function FamiliesPanel() {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const debounced = useDebouncedValue(term);
  const q = useOffsetList(familiesList(debounced));
  const [edit, setEdit] = useState<Family | 'new' | null>(null);
  const [adding, setAdding] = useState<Family | null>(null);
  const remove = useRemoveFamilyMember();
  const readOnly = useSanReadOnly();
  const drop = async (f: Family, guestId: number, name: string) => {
    const ok = await confirm({ title: t('sanatorium.removeMember'), message: name, confirmLabel: t('sanatorium.remove'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    remove.mutate({ id: f.id, guest_id: guestId }, { onError: (e) => toast.error(sanErrorMessage(e, t('errors.generic'))) });
  };
  return (
    <View style={styles.stack}>
      <SearchField testID="family-search" value={term} onChangeText={setTerm} placeholder={t('sanGuests.familySearch')} />
      {!readOnly && <Button testID="family-add" label={t('sanatorium.newFamily')} icon="plus" variant="soft" full onPress={() => setEdit('new')} />}
      {q.isPending ? (
        <LoadingView rows={3} />
      ) : q.isError && !q.data ? (
        <ErrorState onRetry={() => void q.refetch()} />
      ) : q.rows.length === 0 ? (
            <EmptyState title={t('sanatorium.noFamilies')} />
          ) : (
            <>
              {q.rows.map((f) => (
                <Card key={f.id} testID={`family-${f.id}`}>
                  <View style={styles.row}>
                    <Text variant="heading" style={styles.flex}>{f.name}</Text>
                    {!readOnly && <Button testID={`family-edit-${f.id}`} label={t('sanatorium.edit')} variant="soft" size="sm" icon="edit" onPress={() => setEdit(f)} />}
                  </View>
                  {!!f.note && <Text variant="caption" tone="muted">{f.note}</Text>}
                  {f.members.length === 0 && <Text variant="caption" tone="subtle">{t('sanGuests.noMembers')}</Text>}
                  {f.members.map((m) => (
                    <ListRow
                      key={m.id}
                      testID={`family-member-${f.id}-${m.id}`}
                      title={m.full_name}
                      subtitle={[m.relation ? t(`sanatorium.relation.${m.relation}`) : null, m.age != null ? `${m.age} ${t('sanatorium.yearsOld')}` : null].filter(Boolean).join(' · ')}
                      right={readOnly ? undefined : <Button testID={`family-remove-${f.id}-${m.id}`} label={t('sanatorium.remove')} variant="dangerGhost" size="sm" onPress={() => void drop(f, m.id, m.full_name)} />}
                    />
                  ))}
                  {!readOnly && <Button testID={`family-add-member-${f.id}`} label={t('sanatorium.addMember')} variant="link" size="sm" onPress={() => setAdding(f)} />}
                </Card>
              ))}
              {q.hasMore && <Button testID="family-more" label={t('sanatorium.showMore')} variant="soft" full loading={q.loadingMore} onPress={q.onEndReached} />}
            </>
          )}
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={t('sanatorium.family')} scroll>
        {edit && <FamilyForm key={edit === 'new' ? 'new' : edit.id} family={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      </Sheet>
      <Sheet visible={!!adding} onClose={() => setAdding(null)} title={t('sanatorium.addMember')} scroll>
        {adding && <MemberForm key={adding.id} family={adding} onClose={() => setAdding(null)} />}
      </Sheet>
    </View>
  );
}

function FamilyForm({ family, onClose }: { family: Family | null; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(family?.id);
  const save = useSaveFamily();
  const flight = useSingleFlight();
  const [name, setName] = useState(family?.name ?? '');
  const [note, setNote] = useState(family?.note ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (name.trim().length < 2) return setError(t('sanatorium.nameShort'));
    try {
      await save.mutateAsync({ id: family?.id, body: { name: name.trim(), note: optNull(note) } });
      toast.success(t('sanatorium.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="family-sheet">
      <FormInput label={t('sanatorium.name')} value={name} onChangeText={(v) => setName(clip(v, LIMITS.family))} required testID="family-name" />
      <MicInput speech={sp} field="note" label={t('sanatorium.notes')} value={note} onChangeText={(v) => setNote(clip(v, LIMITS.note))} multiline testID="family-note" />
      <ErrorLine message={error} />
      <Button testID="family-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

function MemberForm({ family, onClose }: { family: Family; onClose: () => void }) {
  const { t } = useTranslation();
  const add = useAddFamilyMember();
  const [term, setTerm] = useState('');
  const [relation, setRelation] = useState<string | null>('other');
  const [error, setError] = useState<string | null>(null);
  const inFamily = new Map(family.members.map((m) => [m.id, m.relation] as const));
  const pick = async (id: number) => {
    try {
      await add.mutateAsync({ id: family.id, guest_id: id, relation: relation ?? 'other' });
      toast.success(t('sanatorium.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="member-sheet">
      <ChoiceField label={t('sanatorium.relationLabel')} value={relation} options={RELATIONS.map((r) => ({ value: r as string, label: t(`sanatorium.relation.${r}`) }))} onChange={setRelation} testID="member-relation" />
      <SearchField testID="member-search" value={term} onChangeText={setTerm} placeholder={t('sanatorium.guestSearch')} />
      <GuestResults term={term} step={8}>
        {(g) => <ListRow key={g.id} testID={`member-${g.id}`} title={g.full_name} subtitle={[g.phone, inFamily.has(g.id) && inFamily.get(g.id) ? t(`sanatorium.relation.${inFamily.get(g.id)}`) : null].filter(Boolean).join(' · ') || undefined} chevron onPress={() => void pick(g.id)} />}
      </GuestResults>
      <ErrorLine message={error} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 10 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, flex: { flex: 1 }, form: { gap: 4, paddingBottom: 8 } });
