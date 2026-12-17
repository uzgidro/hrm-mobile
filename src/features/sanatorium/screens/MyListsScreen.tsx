// «Mening ro'yxatlarim»: the doctor's own treatments and ready phrases (two tabs, search, add / edit / delete).
// Opened from the doctor's desk and from the person's profile; personal to the doctor, so nobody else sees it.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Card, Chip, EmptyState, PageHeader, Screen, SearchField, Sheet, Text } from '@/ui';
import { myPhrasesQuery, myProceduresQuery, useDeleteMyPhrase, useDeleteMyProcedure, useSaveMyPhrase, useSaveMyProcedure } from '../api/care2';
import { Denied, QueryBlock, useSanAccess } from '../components/common';
import { ErrorLine } from '../components/forms';
import { MoreText } from '../components/MoreText';
import { SpecialistFields, useSpecialists } from '../components/SpecialistFields';
import { WhenField } from '../components/WhenField';
import { useSingleFlight } from '../simple/useSingleFlight';
import { PHRASE_FIELDS, type MyPhrase, type MyProcedure, type PhraseField } from '../types2';
import { filterByText, planEmpty, planOf, planTime } from '../utils/ownLists';
import { procLine } from '../utils/procWhen';
import { sanErrorMessage } from '../utils/sanatorium';

type Tab = 'procedures' | 'phrases';

export default function MyListsScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('doctor');
  const [tab, setTab] = useState<Tab>('procedures');
  const [text, setText] = useState('');
  const procs = useQuery(myProceduresQuery(allowed));
  const phrases = useQuery(myPhrasesQuery(allowed));
  const [editProc, setEditProc] = useState<MyProcedure | 'new' | null>(null);
  const [editPhrase, setEditPhrase] = useState<MyPhrase | 'new' | null>(null);
  if (!allowed) return <Denied />;
  const cur = tab === 'procedures' ? procs : phrases;
  return (
    <Screen refreshing={cur.isRefetching} onRefresh={() => void cur.refetch()} testID="sanatorium-my-lists-screen">
      <PageHeader title={t('sanDay.my.title')} />
      <View style={styles.stack}>
        <View style={styles.seg} accessibilityRole="tablist" testID="mylists-seg">
          <Chip label={t('sanDay.my.procedures')} selected={tab === 'procedures'} onPress={() => { setTab('procedures'); setText(''); }} testID="mylists-tab-procedures" />
          <Chip label={t('sanDay.my.phrases')} selected={tab === 'phrases'} onPress={() => { setTab('phrases'); setText(''); }} testID="mylists-tab-phrases" />
        </View>
        <SearchField value={text} onChangeText={setText} placeholder={t('sanDay.my.search')} testID="mylists-search" />
        {tab === 'procedures' ? (
          <QueryBlock query={procs}>
            {(rows) => (rows == null ? <EmptyState title={t('sanDay.my.unavailable')} /> : (
              <ProcedureList rows={filterByText(rows, text, (r) => `${r.name} ${r.place ?? ''} ${r.notes ?? ''}`)} total={rows.length} onEdit={setEditProc} />
            ))}
          </QueryBlock>
        ) : (
          <QueryBlock query={phrases}>
            {(rows) => (rows == null ? <EmptyState title={t('sanDay.my.unavailable')} /> : (
              <PhraseList rows={filterByText(rows, text, (r) => r.text)} total={rows.length} onEdit={setEditPhrase} />
            ))}
          </QueryBlock>
        )}
      </View>
      <Sheet visible={!!editProc} onClose={() => setEditProc(null)} title={t(editProc === 'new' ? 'sanDay.my.addProcedure' : 'sanDay.my.editProcedure')} scroll>
        {!!editProc && <ProcedureForm key={editProc === 'new' ? 'new' : editProc.id} row={editProc === 'new' ? null : editProc} onClose={() => setEditProc(null)} />}
      </Sheet>
      <Sheet visible={!!editPhrase} onClose={() => setEditPhrase(null)} title={t(editPhrase === 'new' ? 'sanDay.my.addPhrase' : 'sanDay.my.editPhrase')} scroll>
        {!!editPhrase && <PhraseForm key={editPhrase === 'new' ? 'new' : editPhrase.id} row={editPhrase === 'new' ? null : editPhrase} onClose={() => setEditPhrase(null)} />}
      </Sheet>
    </Screen>
  );
}

function ProcedureList({ rows, total, onEdit }: { rows: MyProcedure[]; total: number; onEdit: (r: MyProcedure | 'new') => void }) {
  const { t } = useTranslation();
  const del = useDeleteMyProcedure();
  const people = useSpecialists();
  const flight = useSingleFlight();
  const [gone, setGone] = useState<number | null>(null);
  // Ask first (the buttons stay as they are), then delete under single-flight with a spinner on that row only.
  const remove = async (r: MyProcedure) => {
    if (!(await confirm({ title: t('sanDay.my.deleteAsk'), message: r.name, confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true }))) return;
    await flight.run(async () => {
      setGone(r.id);
      try {
        await del.mutateAsync(r.id);
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
      } finally {
        setGone(null);
      }
    });
  };
  return (
    <View style={styles.stack}>
      <Button testID="mylists-add-procedure" label={t('sanDay.my.addProcedure')} icon="plus" full onPress={() => onEdit('new')} />
      {total === 0 && <EmptyState title={t('sanDay.my.emptyProcedures')} />}
      {total > 0 && rows.length === 0 && <EmptyState title={t('sanDay.my.nothingFound')} />}
      {rows.map((r) => (
        <Card key={r.id} testID={`my-proc-${r.id}`}>
          <MoreText text={r.name} variant="heading" testID={`my-proc-title-${r.id}`} />
          <Text variant="caption" tone="muted">{[`${r.sessions_total} ${t('sanatorium.sessions')}`, procLine({ ...r, specialty: r.specialty_id ? people.specialty(r.specialty_id) : null }, t)].join(' · ')}</Text>
          {!!r.notes && <MoreText text={r.notes} variant="body" tone="muted" testID={`my-proc-note-${r.id}`} />}
          <View style={styles.actions}>
            <Button testID={`my-proc-edit-${r.id}`} label={t('common.edit')} variant="soft" size="sm" onPress={() => onEdit(r)} />
            <Button testID={`my-proc-del-${r.id}`} label={t('common.delete')} variant="dangerGhost" size="sm" loading={gone === r.id} onPress={() => void remove(r)} />
          </View>
        </Card>
      ))}
    </View>
  );
}

function PhraseList({ rows, total, onEdit }: { rows: MyPhrase[]; total: number; onEdit: (r: MyPhrase | 'new') => void }) {
  const { t } = useTranslation();
  const del = useDeleteMyPhrase();
  const flight = useSingleFlight();
  const [gone, setGone] = useState<number | null>(null);
  // Ask first (the buttons stay as they are), then delete under single-flight with a spinner on that row only.
  const remove = async (r: MyPhrase) => {
    if (!(await confirm({ title: t('sanDay.my.deleteAsk'), message: r.text, confirmLabel: t('common.delete'), cancelLabel: t('common.cancel'), destructive: true }))) return;
    await flight.run(async () => {
      setGone(r.id);
      try {
        await del.mutateAsync(r.id);
      } catch (e) {
        toast.error(sanErrorMessage(e, t('errors.generic')));
      } finally {
        setGone(null);
      }
    });
  };
  return (
    <View style={styles.stack}>
      <Button testID="mylists-add-phrase" label={t('sanDay.my.addPhrase')} icon="plus" full onPress={() => onEdit('new')} />
      {total === 0 && <EmptyState title={t('sanDay.my.emptyPhrases')} />}
      {total > 0 && rows.length === 0 && <EmptyState title={t('sanDay.my.nothingFound')} />}
      {PHRASE_FIELDS.map((f) => {
        const part = rows.filter((r) => r.field === f);
        if (part.length === 0) return null;
        return (
          <View key={f} style={styles.stack}>
            <Text variant="label" tone="muted" accessibilityRole="header">{t(`sanDay.phrase.field.${f}`)}</Text>
            {part.map((r) => (
              <Card key={r.id} testID={`my-phrase-${r.id}`}>
                <MoreText text={r.text} lines={3} variant="body" />
                <View style={styles.actions}>
                  <Button testID={`my-phrase-edit-${r.id}`} label={t('common.edit')} variant="soft" size="sm" onPress={() => onEdit(r)} />
                  <Button testID={`my-phrase-del-${r.id}`} label={t('common.delete')} variant="dangerGhost" size="sm" loading={gone === r.id} onPress={() => void remove(r)} />
                </View>
              </Card>
            ))}
          </View>
        );
      })}
    </View>
  );
}

function ProcedureForm({ row, onClose }: { row: MyProcedure | null; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(row?.id);
  const save = useSaveMyProcedure();
  const flight = useSingleFlight();
  const [name, setName] = useState(row?.name ?? '');
  const [sessions, setSessions] = useState(String(row?.sessions_total ?? 5));
  const people = useSpecialists();
  const [plan, setPlan] = useState(() => planOf(row));
  const [place, setPlace] = useState(row?.place ?? '');
  const [notes, setNotes] = useState(row?.notes ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const n = Number.parseInt(sessions, 10);
    if (name.trim().length < 2) return setError(t('sanatorium.nameShort'));
    if (!Number.isFinite(n) || n < 1 || n > 100) return setError(t('sanatorium.sessionsRange'));
    if (planEmpty(plan)) return setError(t('sanVisit.timeEmpty'));
    // Untouched = not sent, the server keeps it (also one nobody works in at the moment).
    const changed = (plan.specialtyId ?? null) !== (row?.specialty_id ?? null);
    const specialty = people.keep(plan.specialtyId);
    const who = specialty ? people.specialty(specialty) : null;
    try {
      await save.mutateAsync({
        id: row?.id,
        body: { name: name.trim(), sessions_total: n, time_text: planTime(plan), place: place.trim() || null, notes: notes.trim() || null, ...(changed ? { specialty_id: specialty } : {}) },
        who: who && who.toLocaleLowerCase() !== name.trim().toLocaleLowerCase() ? t('sanVisit.byWhom', { name: who }) : null,
      });
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="my-proc-form">
      <FormInput label={t('sanatorium.procedureName')} value={name} onChangeText={setName} required maxLength={255} testID="my-proc-name" />
      <FormInput label={t('sanatorium.sessionsTotal')} value={sessions} onChangeText={setSessions} keyboardType="number-pad" required testID="my-proc-sessions" />
      <WhenField value={plan} onChange={(x) => setPlan((v) => ({ ...v, ...x }))} testID="my-proc-when" />
      <SpecialistFields value={plan} onChange={(x) => setPlan((v) => ({ ...v, ...x }))} people={people} anyone={false} testID="my-proc-who" />
      <FormInput label={t('sanatorium.place')} value={place} onChangeText={setPlace} maxLength={100} testID="my-proc-place" />
      <MicInput speech={sp} field="notes" label={t('sanatorium.notes')} value={notes} onChangeText={setNotes} multiline maxLength={2000} testID="my-proc-notes" />
      <ErrorLine message={error} testID="my-proc-error" />
      <Button testID="my-proc-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

function PhraseForm({ row, onClose }: { row: MyPhrase | null; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(row?.id);
  const save = useSaveMyPhrase();
  const flight = useSingleFlight();
  const [field, setField] = useState<PhraseField>(row?.field ?? 'complaint');
  const [text, setText] = useState(row?.text ?? '');
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (text.trim().length < 2) return setError(t('sanDay.phrase.tooShort'));
    try {
      await save.mutateAsync({ id: row?.id, body: { field, text: text.trim() } });
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="my-phrase-form">
      <Text variant="label" tone="muted">{t('sanDay.phrase.where')}</Text>
      <View style={styles.seg}>
        {PHRASE_FIELDS.map((f) => <Chip key={f} label={t(`sanDay.phrase.field.${f}`)} selected={field === f} onPress={() => setField(f)} testID={`my-phrase-field-${f}`} />)}
      </View>
      <MicInput speech={sp} field="text" label={t('sanDay.phrase.text')} value={text} onChangeText={setText} multiline required maxLength={500} testID="my-phrase-text" />
      <ErrorLine message={error} testID="my-phrase-error" />
      <Button testID="my-phrase-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  seg: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  form: { gap: 6, paddingBottom: 8 },
});
