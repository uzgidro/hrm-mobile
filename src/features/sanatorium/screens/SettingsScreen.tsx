// Registrar settings: staff, specialties and the public texts / discount rules.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { ListFilterBar } from '@/components/ListFilterBar';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, EmptyState, ListRow, PageHeader, Screen, Segmented, Sheet, Text } from '@/ui';
import { useSaveSettings, useSaveSpecialty } from '../api/mutations';
import { BulkToolbar, SelectBox, useSelection } from '../bulk';
import { allSpecialtiesQuery, settingsQuery, staffQuery } from '../api/queries';
import { ChoiceField, ErrorLine, optNull, SwitchRow } from '../components/forms';
import { Denied, QueryBlock, useSanAccess, useSanReadOnly } from '../components/common';
import { QueueBoardCard } from '../components/QueueBoardCard';
import { StaffSheet } from '../components/StaffSheet';
import { hasVisitSettings, VisitSettings } from '../simple/components/VisitSettings';
import { FeaturesPanel } from './sections1/FeaturesPanel';
import { PoiField, usePoiOn } from '../components/sections1/PoiField';
import { SPECIALTY_KINDS, type SanRole, type SanSettings, type Specialty, type SpecialtyKind, type StaffMember } from '../types';
import { formatUzPhone } from '@/utils/phone';
import { sanErrorMessage } from '../utils/sanatorium';
import { filterStaff, staffRoles, type StaffFilter } from '../utils/staffParity';
import { useSingleFlight } from '../simple/useSingleFlight';

type Seg = 'staff' | 'specialties' | 'texts' | 'sections' | 'visit';
const SEGS: Seg[] = ['staff', 'specialties', 'texts', 'sections', 'visit'];
const ROLES: SanRole[] = ['registrar', 'room_keeper', 'kitchen', 'doctor', 'nurse', 'housekeeper', 'manager'];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const allowed = useSanAccess('registrar');
  // The view-only chairman reads staff, specialties and texts; add / edit / save are not drawn.
  const readOnly = useSanReadOnly();
  // `?tab=` lets the setup checklist open the tab where an item is filled in.
  const params = useLocalSearchParams<{ tab?: string }>();
  const [seg, setSeg] = useState<Seg>(() => (SEGS.includes(params?.tab as Seg) ? (params.tab as Seg) : 'staff'));
  const [filter, setFilter] = useState<StaffFilter>({ q: '', role: '', active: '' });
  const staff = useQuery(staffQuery(allowed && seg === 'staff'));
  const specs = useQuery(allSpecialtiesQuery(allowed && seg === 'specialties'));
  const settings = useQuery(settingsQuery(allowed));
  const [editStaff, setEditStaff] = useState<StaffMember | 'new' | null>(null);
  const [editSpec, setEditSpec] = useState<Specialty | 'new' | null>(null);
  const sel = useSelection();
  if (!allowed) return <Denied />;
  const cur = seg === 'staff' ? staff : seg === 'specialties' ? specs : settings;

  return (
    <Screen refreshing={cur.isRefetching} onRefresh={() => void cur.refetch()} testID="sanatorium-settings-screen">
      <PageHeader
        title={t('sanatorium.nav.settings')}
        right={
          readOnly ? undefined : seg === 'staff' ? (
            <Button testID="staff-add" label={t('sanatorium.add')} icon="plus" size="sm" onPress={() => setEditStaff('new')} />
          ) : seg === 'specialties' ? (
            <Button testID="spec-add" label={t('sanatorium.add')} icon="plus" size="sm" onPress={() => setEditSpec('new')} />
          ) : undefined
        }
      />
      <Segmented
        testID="settings-seg"
        value={seg}
        onChange={setSeg}
        options={[
          { value: 'staff', label: t('sanatorium.staff') },
          { value: 'specialties', label: t('sanatorium.specialties') },
          { value: 'texts', label: t('sanatorium.texts') },
          ...(hasVisitSettings(settings.data) ? [{ value: 'visit' as const, label: t('sanSimple.set.tab') }] : []),
          { value: 'sections', label: t('san1.sections') },
        ]}
      />
      <View style={styles.body}>
        {seg === 'staff' && (
          <QueryBlock query={staff}>
            {(all) => {
              const items = filterStaff(all, filter);
              return (
                <View style={styles.stack}>
                  <ListFilterBar
                    flush
                    testID="staff-filter"
                    search={filter.q}
                    onSearch={(q) => setFilter((f) => ({ ...f, q }))}
                    placeholder={t('sanStaff.staff.search')}
                    resultCount={items.length}
                    groups={[
                      { key: 'role', title: t('sanatorium.roles'), allValue: '', value: filter.role, options: ROLES.map((r) => ({ value: r as string, label: t(`sanatorium.role.${r}`) })), onChange: (v) => setFilter((f) => ({ ...f, role: v as SanRole | '' })) },
                      { key: 'active', title: t('sanatorium.statusLabel'), allValue: '', value: filter.active, options: [{ value: '1', label: t('sanatorium.active') }, { value: '0', label: t('sanatorium.inactive') }], onChange: (v) => setFilter((f) => ({ ...f, active: v as '' | '1' | '0' })) },
                    ]}
                  />
                  {items.length === 0 ? (
                    <EmptyState title={t('sanatorium.noStaff')} />
                  ) : (
                    items.map((m) => (
                      <ListRow
                        key={m.id}
                        pressable
                        testID={`staff-${m.id}`}
                        title={m.full_name}
                        subtitle={[...staffRoles(m).map((r) => t(`sanatorium.role.${r}`)), ...(m.specialties?.length ? m.specialties.map((x) => x.name) : [m.specialty])].filter(Boolean).join(' · ')}
                        below={
                          !!m.cabinet || !!m.phone || m.is_external ? (
                            <View style={styles.badges}>
                              {!!m.cabinet && <Badge testID={`staff-cabinet-${m.id}`} label={`${t('sanatorium.cabinet')}: ${m.cabinet}`} tone="brand" />}
                              {!!m.phone && <Badge testID={`staff-phone-${m.id}`} label={formatUzPhone(m.phone)} tone="neutral" />}
                              {m.is_external && <Badge testID={`staff-invited-${m.id}`} label={t('sanatorium.external')} tone="info" />}
                            </View>
                          ) : undefined
                        }
                        right={!m.is_active ? <Badge label={t('sanatorium.inactive')} tone="neutral" /> : undefined}
                        chevron={!readOnly}
                        onPress={readOnly ? undefined : () => setEditStaff(m)}
                      />
                    ))
                  )}
                </View>
              );
            }}
          </QueryBlock>
        )}
        {seg === 'specialties' && (
          <QueryBlock query={specs}>
            {(items) => (
              <View style={styles.stack}>
                <BulkToolbar entity="specialties" filter={{ include_inactive: true }} sel={sel} allIds={items.map((s) => s.id)} />
                {items.map((s) => (
                  <ListRow
                    key={s.id}
                    pressable
                    testID={`spec-${s.id}`}
                    title={s.name}
                    subtitle={t(`sanatorium.kind.${s.kind}`)}
                    left={sel.on ? <SelectBox on={sel.has(s.id)} onPress={() => sel.toggle(s.id)} testID={`spec-check-${s.id}`} /> : undefined}
                    right={!s.is_active ? <Badge label={t('sanatorium.inactive')} tone="neutral" /> : undefined}
                    chevron={!readOnly && !sel.on}
                    onPress={sel.on ? () => sel.toggle(s.id) : readOnly ? undefined : () => setEditSpec(s)}
                  />
                ))}
              </View>
            )}
          </QueryBlock>
        )}
        {seg === 'sections' && <FeaturesPanel />}
        {seg === 'visit' && settings.data && (
          <View style={styles.stack}>
            <VisitSettings key={JSON.stringify(settings.data)} s={settings.data} />
            <QueueBoardCard />
          </View>
        )}
        {seg === 'texts' && <QueryBlock query={settings}>{(s) => <TextsForm key={JSON.stringify(s)} s={s} />}</QueryBlock>}
      </View>
      <StaffSheet staff={editStaff} onClose={() => setEditStaff(null)} />
      <SpecialtySheet spec={editSpec} onClose={() => setEditSpec(null)} />
    </Screen>
  );
}

function SpecialtySheet({ spec, onClose }: { spec: Specialty | 'new' | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!spec} onClose={onClose} title={t('sanatorium.specialty')} scroll>
      {spec && <SpecialtyForm key={spec === 'new' ? 'new' : spec.id} spec={spec === 'new' ? null : spec} onClose={onClose} />}
    </Sheet>
  );
}

function SpecialtyForm({ spec, onClose }: { spec: Specialty | null; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveSpecialty();
  const flight = useSingleFlight();
  const [name, setName] = useState(spec?.name ?? '');
  const [kind, setKind] = useState<SpecialtyKind>((spec?.kind as SpecialtyKind) ?? 'doctor');
  const [active, setActive] = useState(spec?.is_active ?? true);
  const poiOn = usePoiOn();
  const [poiId, setPoiId] = useState<number | null>(spec?.poi_id ?? null);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (name.trim().length < 2) return setError(t('sanatorium.nameShort'));
    try {
      await save.mutateAsync({ id: spec?.id, body: { name: name.trim(), kind, is_active: active, ...(poiOn ? { poi_id: poiId } : {}) } });
      toast.success(t('sanatorium.saved'));
      onClose();
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <View style={styles.form} testID="specialty-sheet">
      <FormInput label={t('sanatorium.name')} value={name} onChangeText={setName} required testID="spec-name" />
      <ChoiceField label={t('sanatorium.kindLabel')} value={kind} options={SPECIALTY_KINDS.map((k) => ({ value: k, label: t(`sanatorium.kind.${k}`) }))} onChange={(v) => v && setKind(v)} testID="spec-kind" />
      <PoiField value={poiId} onChange={setPoiId} testID="spec-poi" />
      <SwitchRow label={t('sanatorium.active')} value={active} onChange={setActive} testID="spec-active" />
      <ErrorLine message={error} />
      <Button testID="spec-save" label={t('common.save')} full loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />
    </View>
  );
}

function TextsForm({ s }: { s: SanSettings }) {
  const { t } = useTranslation();
  const sp = useSpeech('settings');
  const save = useSaveSettings();
  const flight = useSingleFlight();
  const readOnly = useSanReadOnly();
  const [contacts, setContacts] = useState(s.contacts ?? '');
  const [addresses, setAddresses] = useState(s.addresses ?? '');
  const [hours, setHours] = useState(s.work_hours ?? '');
  const [about, setAbout] = useState(s.about ?? '');
  const [percent, setPercent] = useState(String(s.child_discount_percent ?? 0));
  const [age, setAge] = useState(String(s.child_age_limit ?? 0));
  const [infant, setInfant] = useState(String(s.infant_no_bed_age ?? 3));
  const [emp, setEmp] = useState(String(s.employee_discount_percent ?? 0));
  const [digest, setDigest] = useState(s.weekly_digest ?? true);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    const p = Number.parseInt(percent, 10);
    const a = Number.parseInt(age, 10);
    if (!Number.isFinite(p) || p < 0 || p > 100) return setError(t('sanatorium.percentRange'));
    if (!Number.isFinite(a) || a < 0 || a > 18) return setError(t('sanatorium.ageRange'));
    const inf = Number.parseInt(infant, 10);
    if (!Number.isFinite(inf) || inf < 0 || inf > 10) return setError(t('sanatorium.infantRange'));
    const ep = Number.parseInt(emp, 10);
    if (!Number.isFinite(ep) || ep < 0 || ep > 100) return setError(t('sanatorium.percentRange'));
    try {
      await save.mutateAsync({
        contacts: optNull(contacts),
        addresses: optNull(addresses),
        work_hours: optNull(hours),
        about: optNull(about),
        child_discount_percent: p,
        child_age_limit: a,
        infant_no_bed_age: inf,
        // An older server does not know the field.
        ...(s.employee_discount_percent !== undefined || ep > 0 ? { employee_discount_percent: ep } : {}),
        // The Monday message: only a server that knows the setting gets it.
        ...(s.weekly_digest !== undefined ? { weekly_digest: digest } : {}),
      });
      setError(null);
      toast.success(t('sanatorium.saved'));
    } catch (e) {
      setError(sanErrorMessage(e, t('errors.generic')));
    }
  };
  return (
    <Card testID="settings-texts">
      <MicInput speech={sp} field="contacts" label={t('sanatorium.contacts')} value={contacts} onChangeText={readOnly ? () => {} : setContacts} multiline maxLength={2000} testID="set-contacts" />
      <MicInput speech={sp} field="addresses" label={t('sanatorium.addresses')} value={addresses} onChangeText={readOnly ? () => {} : setAddresses} multiline maxLength={2000} testID="set-addresses" />
      <FormInput label={t('sanatorium.workHours')} value={hours} onChangeText={readOnly ? () => {} : setHours} maxLength={500} testID="set-hours" />
      <MicInput speech={sp} field="about" label={t('sanatorium.about')} value={about} onChangeText={readOnly ? () => {} : setAbout} multiline maxLength={2000} testID="set-about" />
      <FormInput label={t('sanatorium.childDiscountPercent')} value={percent} onChangeText={readOnly ? () => {} : setPercent} keyboardType="number-pad" testID="set-percent" />
      <FormInput label={t('sanatorium.childAgeLimit')} value={age} onChangeText={readOnly ? () => {} : setAge} keyboardType="number-pad" testID="set-age" />
      <FormInput label={t('sanatorium.infantAge')} value={infant} onChangeText={readOnly ? () => {} : setInfant} keyboardType="number-pad" testID="set-infant" />
      <Text variant="caption" tone="muted">{t('sanatorium.infantAgeHint')}</Text>
      <FormInput label={t('sanatorium.money.employeeDiscount')} value={emp} onChangeText={readOnly ? () => {} : setEmp} keyboardType="number-pad" testID="set-emp-percent" />
      <Text variant="caption" tone="muted">{t('sanatorium.money.employeeDiscountHint')}</Text>
      {s.weekly_digest !== undefined && (
        <>
          <SwitchRow label={t('sanDay.week.digest')} value={digest} onChange={readOnly ? () => {} : setDigest} testID="set-weekly-digest" />
          <Text variant="caption" tone="muted">{t('sanDay.week.digestHint')}</Text>
        </>
      )}
      <ErrorLine message={error} />
      {!readOnly && <Button testID="settings-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending || flight.pending} onPress={() => void flight.run(submit)} />}
      <Text variant="caption" tone="muted" style={styles.hint}>{t('sanatorium.textsHint')}</Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 12 },
  stack: { gap: 8 },
  form: { gap: 4, paddingBottom: 8 },
  hint: { marginTop: 8 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
});
