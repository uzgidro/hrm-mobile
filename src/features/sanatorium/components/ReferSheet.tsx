// Referral («yo'llanma») window: tick several doctors (or specialties), one shared note. Everybody goes to the
// live queue by default; a doctor may get a chosen free time instead. A full day never blocks sending.
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { DictatedInput } from '@/features/medicalExam/dictation/DictatedInput';
import { Icon } from '@/components/Icon';
import { toast } from '@/lib/toast';
import { useKeptDraft } from '@/lib/useKeptDraft';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import { Button, Chip, SearchField, Sheet, Text } from '@/ui';
import { useReferMany } from '../api/mutations';
import { doctorsQuery, specialtiesQuery } from '../api/queries';
import { slotsQuery } from '../simple/api';
import { sameTime } from '../simple/utils';
import { useSingleFlight } from '../simple/useSingleFlight';
import type { Appointment } from '../types';
import { sanErrorMessage, todayIso, toLocalIso } from '../utils/sanatorium';
import { buildTargets, MAX_REFERRAL_TARGETS, outcomeKind, targetKey, type PickedTarget } from '../utils/referrals';
import { REFER_NOTE_MAX, referSpecialties } from '../utils/staffParity';
import { DateField, ErrorLine } from './forms';
import { PhraseChips } from './PhraseChips';
import { RestoredNote } from './RestoredNote';

export function ReferSheet({ appt, onClose }: { appt: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!appt} onClose={onClose} title={t('sanCare.refer.title')} scroll>
      {appt && <ReferForm key={appt.id} appt={appt} onClose={onClose} />}
    </Sheet>
  );
}

const fold = (s: string) => s.toLocaleLowerCase();
type Draft = { picked: PickedTarget[]; note: string };
const BLANK: Draft = { picked: [], note: '' };

// Mounted per opening: it starts from what was left unsent for this visit, or empty.
function ReferForm({ appt, onClose }: { appt: Appointment; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const doctors = useQuery(doctorsQuery());
  const specialties = useQuery(specialtiesQuery());
  const refer = useReferMany();
  const flight = useSingleFlight();
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<PickedTarget[]>([]);
  const [note, setNote] = useState('');
  const [speaking, setSpeaking] = useState(0);
  const onBusy = (delta: 1 | -1) => setSpeaking((n) => n + delta);
  const [error, setError] = useState<string | null>(null);
  const fill = (d: Draft) => {
    // A time that went by meanwhile is not offered again: the guest goes to the queue.
    setPicked(d.picked.map((x) => (x.at && dayjs(x.at).isBefore(dayjs()) ? { ...x, at: null, day: null } : x)));
    setNote(d.note);
  };
  const kept = useKeptDraft<Draft>({ key: `sanatorium|refer:${appt.id}`, value: { picked, note }, initial: BLANK, restore: fill });
  const clear = async () => {
    await kept.reset();
    fill(BLANK);
    setError(null);
  };
  const q = fold(search.trim());
  const [shown, setShown] = useState({ doctor: 40, specialty: 40 });

  const rows = useMemo(() => {
    const docs = (doctors.data ?? []).map((d) => ({ key: targetKey({ doctorId: d.id }), doctorId: d.id, specialtyId: undefined as number | undefined, title: d.full_name ?? `#${d.id}`, sub: d.specialty ?? '' }));
    const specs = referSpecialties(specialties.data ?? []).map((s) => ({ key: targetKey({ specialtyId: s.id }), doctorId: undefined as number | undefined, specialtyId: s.id, title: t('sanCare.refer.specialtyRow', { name: s.name }), sub: '' }));
    return [...docs, ...specs].filter((r) => !q || fold(`${r.title} ${r.sub}`).includes(q));
  }, [doctors.data, specialties.data, q, t]);

  const isOn = (key: string) => picked.some((x) => x.key === key);
  const toggle = (r: { key: string; doctorId?: number; specialtyId?: number }) => {
    setError(null);
    setPicked((list) => {
      if (list.some((x) => x.key === r.key)) return list.filter((x) => x.key !== r.key);
      if (list.length >= MAX_REFERRAL_TARGETS) {
        setError(t('sanCare.refer.tooMany', { n: MAX_REFERRAL_TARGETS }));
        return list;
      }
      return [...list, { key: r.key, doctorId: r.doctorId, specialtyId: r.specialtyId }];
    });
  };
  const setAt = (key: string, at: string | null, day?: string) => setPicked((list) => list.map((x) => (x.key === key ? { ...x, at, ...(day ? { day } : {}) } : x)));
  const nameOf = (x: PickedTarget) => rows.find((r) => r.key === x.key)?.title ?? (x.doctorId ? doctors.data?.find((d) => d.id === x.doctorId)?.full_name : specialties.data?.find((s) => s.id === x.specialtyId)?.name) ?? x.key;

  const submit = async () => {
    if (picked.length === 0) return setError(t('sanCare.refer.nobody'));
    if (note.trim().length > REFER_NOTE_MAX) return setError(t('sanStaff.desk.tooLong', { max: REFER_NOTE_MAX }));
    try {
      const out = await refer.mutateAsync({ id: appt.id, targets: buildTargets(picked), ...(note.trim() ? { referral_note: note.trim() } : {}) });
      const kind = outcomeKind(out);
      if (kind === 'none') return setError(t('sanCare.refer.oldServerNone'));
      await kept.drop();
      if (kind === 'partial') toast.info(t('sanCare.refer.oldServerPartial', { n: out.sent }));
      else toast.success(t('sanCare.refer.sentN', { n: out.sent }));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.body} testID="refer-sheet">
      {kept.restored && <RestoredNote text={t('sanVisit.draft.formKept')} action={t('sanVisit.draft.clear')} onClear={() => void clear()} testID="refer-restored" />}
      <SearchField value={search} onChangeText={setSearch} placeholder={t('sanCare.refer.searchDoctor')} testID="refer-search" />
      <ScrollView style={styles.pickList} nestedScrollEnabled testID="refer-list">
        {(['doctor', 'specialty'] as const).map((kind) => {
          const group = rows.filter((r) => (kind === 'doctor' ? !!r.doctorId : !r.doctorId));
          const part = group.slice(0, shown[kind]);
          if (part.length === 0) return null;
          return (
            <View key={kind} style={styles.list} accessibilityRole="list">
              <Text variant="caption" tone="muted" weight="700">{t(kind === 'doctor' ? 'sanCare.refer.doctors' : 'sanCare.refer.desks')}</Text>
              {part.map((r) => {
                const on = isOn(r.key);
                return (
                  <Pressable
                    key={r.key}
                    testID={`refer-pick-${r.key}`}
                    onPress={() => toggle(r)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={[r.title, r.sub].filter(Boolean).join(', ')}
                    style={[styles.row, { backgroundColor: on ? c.brandSoft : c.surface, borderColor: on ? c.brand : c.border }]}
                  >
                    <View style={styles.flex}>
                      <Text variant="body" weight="600">{r.title}</Text>
                      {!!r.sub && <Text variant="caption" tone="muted">{r.sub}</Text>}
                    </View>
                    {on && <Icon name="check" size={20} color={c.brandStrong} />}
                  </Pressable>
                );
              })}
              {group.length > part.length && (
                <Button testID={`refer-more-${kind}`} label={t('sanatorium.showMore')} variant="link" size="sm" onPress={() => setShown((n) => ({ ...n, [kind]: n[kind] + 40 }))} />
              )}
            </View>
          );
        })}
        {rows.length === 0 && <Text variant="caption" tone="muted">{t('sanCare.refer.notFound')}</Text>}
      </ScrollView>
      {picked.length > 0 && (
        <View style={styles.list} testID="refer-picked">
          <Text variant="heading">{t('sanCare.refer.picked', { n: picked.length })}</Text>
          {picked.map((x) => <PickedRow key={x.key} x={x} name={nameOf(x)} onAt={(at, day) => setAt(x.key, at, day)} />)}
        </View>
      )}
      <DictatedInput clip={`sanatorium|refer:${appt.id}|note`} limit={REFER_NOTE_MAX} onBusy={onBusy} label={t('sanCare.refer.note')} value={note} onChangeText={setNote} multiline maxLength={REFER_NOTE_MAX} testID="refer-note" />
      <PhraseChips field="referral_note" value={note} onChange={setNote} max={REFER_NOTE_MAX} testID="refer-note-phrases" />
      <ErrorLine message={error} testID="refer-error" />
      <Button testID="refer-save" label={t('sanCare.refer.send')} full disabled={picked.length === 0 || speaking > 0} loading={refer.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

/** One picked target: «Navbat bo'yicha» by default, an optional free time of the chosen day. */
function PickedRow({ x, name, onAt }: { x: PickedTarget; name: string; onAt: (at: string | null, day?: string) => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [open, setOpen] = useState(false);
  const [day, setDay] = useState(todayIso());
  const slots = useQuery(slotsQuery(x.doctorId ?? 0, day, x.duration ?? 20, open && !!x.doctorId));
  return (
    <View style={[styles.picked, { borderColor: c.border, backgroundColor: c.surface }]} testID={`refer-target-${x.key}`}>
      <Text variant="body" weight="600">{name}</Text>
      <View style={styles.wrap}>
        <Chip label={x.at ? dayjs(x.at).format('HH:mm') : t('sanCare.queue')} selected tone={x.at ? 'info' : 'neutral'} testID={`refer-when-${x.key}`} />
        {!!x.doctorId && !open && <Button label={t('sanCare.refer.pickTime')} variant="soft" size="sm" onPress={() => setOpen(true)} testID={`refer-time-${x.key}`} />}
        {!!x.at && <Button label={t('sanCare.refer.backToQueue')} variant="ghost" size="sm" onPress={() => onAt(null)} testID={`refer-queue-${x.key}`} />}
      </View>
      {open && !!x.doctorId && (
        <View style={styles.list}>
          <DateField label={t('sanCare.refer.pickDay')} value={day} min={todayIso()} onChange={(v) => { setDay(v); onAt(null); }} testID={`refer-day-${x.key}`} />
          <View style={styles.wrap}>
            {(slots.data ?? []).map((s) => (
              <Chip key={s} label={dayjs(s).format('HH:mm')} selected={sameTime(x.at, s)} onPress={() => onAt(toLocalIso(s), day)} testID={`refer-slot-${x.key}-${dayjs(s).format('HHmm')}`} />
            ))}
          </View>
          {!slots.isPending && (slots.data ?? []).length === 0 && <Text variant="caption" tone="muted" testID={`refer-noslots-${x.key}`}>{t('sanCare.refer.noSlots')}</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 8, paddingBottom: 8 },
  list: { gap: 6 },
  pickList: { maxHeight: 300 },
  flex: { flex: 1 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: radii.lg, borderWidth: 1.5, minHeight: 48 },
  picked: { gap: 6, padding: 12, borderRadius: radii.lg, borderWidth: 1 },
});
