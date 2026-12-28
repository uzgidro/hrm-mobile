// The organization fields of the registrar's forms. The names live in one directory: one is picked
// from the list, and one that is not there yet is added from the same list, without leaving the form.
import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { useAuthStore } from '@/store/authStore';
import { Button, SelectField, Text } from '@/ui';
import { foldText } from '@/utils/searchFold';
import { fetchOrganizations, orgsList, orgsQuery, useSaveOrganization, type Organization } from '../api/sections2';
import { useOffsetList } from '../api/useOffsetList';
import { useSanFeatures } from '../utils/features';
import { parseOrgDuplicate } from '../utils/guestsAudit';
import { hasSanRole, sanErrorInfo, sanErrorMessage } from '../utils/sanatorium';
import { useSingleFlight } from '../simple/useSingleFlight';

type Org = Pick<Organization, 'id' | 'name'>;
const MAX = 255;

/**
 * Adds an organization by its name and answers the saved record.
 * The server compares names loosely («GES MChJ» = «MChJ "GES"»): a company that is already there is
 * picked instead of being written twice, and one switched off earlier is switched on again.
 */
function useAddOrganization() {
  const { t } = useTranslation();
  const save = useSaveOrganization();
  const flight = useSingleFlight();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const add = (raw: string) =>
    flight.run(async (): Promise<Org | null> => {
      const name = raw.trim().slice(0, MAX);
      setError(null);
      setNote(null);
      if (name.length < 2) {
        setError(t('sanGuests.orgPick.short'));
        return null;
      }
      try {
        const o = await save.mutateAsync({ body: { name } });
        setNote(t('sanGuests.orgPick.added'));
        return o;
      } catch (e) {
        const info = sanErrorInfo(e);
        const dup = info.code === 'duplicate_organization' ? parseOrgDuplicate(info.params) : null;
        if (!dup?.id) {
          setError(sanErrorMessage(e, t('errors.generic')));
          return null;
        }
        try {
          if (dup.active) {
            setNote(t('sanGuests.orgPick.existed'));
            return { id: dup.id, name: dup.name };
          }
          const { id, ...body } = (await fetchOrganizations(dup.name.slice(0, 100), true)).find((o) => o.id === dup.id)!;
          const back = await save.mutateAsync({ id, body: { ...body, is_active: true, force: true } });
          setNote(t('sanGuests.orgPick.revived'));
          return back;
        } catch (e2) {
          setError(sanErrorMessage(e2, t('errors.generic')));
          return null;
        }
      }
    });
  return { add, busy: flight.pending, error, note, reset: () => { setError(null); setNote(null); } };
}

/** Adding waits for the server: the answer goes to the form as it is by then, not as it was at the press. */
function useLatest<T>(fn: (v: T) => void) {
  const ref = useRef(fn);
  useLayoutEffect(() => { ref.current = fn; });
  return (v: T) => ref.current(v);
}

/** Who pays for the stay; the value is the organization's id. */
export function OrgIdField({ label, value, noneLabel, onChange, testID }: { label: string; value: number | null; noneLabel: string; onChange: (id: number | null) => void; testID?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState('');
  const orgs = useOffsetList(orgsList(term));
  const create = useAddOrganization();
  const change = useLatest(onChange);
  const [picked, setPicked] = useState<Org>();
  const found = picked?.id === value ? picked : orgs.rows.find((o) => o.id === value);
  // The saved one may be beyond the loaded pages or switched off: the whole directory names it.
  const all = useQuery(orgsQuery('', true, value != null && !found && !orgs.isPending));
  const shown = value == null ? noneLabel : (found ?? all.data?.find((o) => o.id === value))?.name;
  const choose = (o: Org | undefined) => { setPicked(o); change(o?.id ?? null); setOpen(false); };
  return (
    <>
      <SelectField style={styles.field} label={label} value={shown} onPress={() => { create.reset(); setOpen(true); }} testID={testID} />
      <Note text={create.note} testID={testID} />
      {open && (
        <PickerModal
          visible title={label} avatars={false} loading={orgs.isPending}
          options={[{ value: 0, label: noneLabel }, ...orgs.rows.map((o) => ({ value: o.id, label: o.name, subLabel: o.tin ?? undefined }))]}
          selected={value ?? 0}
          onClose={() => setOpen(false)}
          onSelect={(id) => choose(orgs.rows.find((o) => o.id === id))}
          error={orgs.isError && !orgs.data} onRetry={() => void orgs.refetch()}
          onSearchChange={setTerm} onEndReached={orgs.onEndReached} loadingMore={orgs.loadingMore}
          creating={create.busy} createError={create.error} createLabel={(name) => t('sanGuests.orgPick.add', { name })}
          onCreate={(text) => void create.add(text).then((o) => { if (o) choose(o); })}
        />
      )}
    </>
  );
}

/**
 * The guest's own organization; the value is its NAME (a guest may have written it by hand in the
 * public form or the bot). A name the directory does not hold stays as it is and can be added with one press.
 */
export function OrgNameField({ label, value, onChange, testID }: { label: string; value: string; onChange: (name: string) => void; testID?: string }) {
  const { t } = useTranslation();
  const features = useSanFeatures();
  const registrar = hasSanRole(useAuthStore((s) => s.user), 'registrar');
  const enabled = registrar && features.on('documents');
  const [open, setOpen] = useState(false);
  const orgs = useQuery(orgsQuery('', false, enabled));
  const [term, setTerm] = useState('');
  const paged = useOffsetList(orgsList(term, enabled && open));
  const create = useAddOrganization();
  const change = useLatest(onChange);
  const name = value.trim();
  // The same name in another script or with another apostrophe is the same row (the server search does not fold them).
  const known = useMemo(
    () => (name ? orgs.data?.find((o) => o.name === name) ?? orgs.data?.find((o) => foldText(o.name) === foldText(name)) : undefined),
    [orgs.data, name],
  );
  const names = useMemo(() => [...new Map(paged.rows.map((o) => [o.name, o] as const)).values()], [paged.rows]);

  // Without the directory (section off, or not a registrar) the name is typed as before.
  if (!enabled) return <FormInput label={label} value={value} maxLength={MAX} onChangeText={onChange} testID={testID} />;
  return (
    <>
      <SelectField style={styles.field} label={label} value={name || undefined} placeholder={t('sanGuests.orgPick.placeholder')} onPress={() => { create.reset(); setOpen(true); }} testID={testID} />
      <Note text={create.note} testID={testID} />
      {!!name && !known && !!orgs.data && (
        <View style={styles.unknown}>
          <Text variant="caption" tone="muted" style={styles.flex}>{create.error ?? t('sanGuests.orgPick.notInList')}</Text>
          <Button size="sm" variant="ghost" label={t('sanGuests.orgPick.remember')} loading={create.busy} testID={`${testID ?? 'org'}-remember`}
            onPress={() => void create.add(name).then((o) => { if (o) change(o.name); })} />
        </View>
      )}
      {open && (
        <PickerModal
          visible title={label} avatars={false} loading={paged.isPending}
          error={paged.isError && !paged.data} onRetry={() => void paged.refetch()}
          onSearchChange={setTerm} onEndReached={paged.onEndReached} loadingMore={paged.loadingMore}
          // -1 = the hand-written name that is not in the directory.
          options={[{ value: 0, label: t('sanatorium.none') }, ...(name && !known ? [{ value: -1, label: name }] : []), ...names.map((o) => ({ value: o.id, label: o.name, subLabel: o.tin ?? undefined }))]}
          selected={!name ? 0 : known ? known.id : -1}
          onClose={() => setOpen(false)}
          onSelect={(id) => { if (id !== -1) change(id === 0 ? '' : names.find((o) => o.id === id)!.name); setOpen(false); }}
          creating={create.busy} createError={create.error} createLabel={(text) => t('sanGuests.orgPick.add', { name: text })}
          onCreate={(text) => void create.add(text).then((o) => { if (o) { change(o.name); setOpen(false); } })}
        />
      )}
    </>
  );
}

function Note({ text, testID }: { text: string | null; testID?: string }) {
  return text ? <Text variant="caption" tone="success" testID={`${testID ?? 'org'}-note`}>{text}</Text> : null;
}

const styles = StyleSheet.create({
  // The same gap below as FormInput.
  field: { marginBottom: 14 },
  flex: { flex: 1 },
  unknown: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
