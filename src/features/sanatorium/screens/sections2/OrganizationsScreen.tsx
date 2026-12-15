// Organizations (customers billed for stays): registrar CRUD, search, and the invoice for a period
// (summary + PDF / DOCX download).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FormInput } from '@/components/FormInput';
import { MicInput, useSpeech } from '@/features/sanatorium/spoken/MicField';
import { SANATORIUM_ORG_INVOICE_FILE } from '@/api/urls';
import { toast } from '@/lib/toast';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { Badge, Button, Card, EmptyState, ListRow, SearchField, Sheet, Text } from '@/ui';
import { invoiceQuery, orgsQuery, useDeleteOrganization, useSaveOrganization, type Organization } from '../../api/sections2';
import { BulkToolbar, RowBox, useSelection } from '../../bulk';
import { QueryBlock } from '../../components/common';
import { DateField, ErrorLine, SwitchRow } from '../../components/forms';
import { ChipWrap, DownloadButton, RowTools, SectionScreen, useConfirmDelete } from '../../components/sections2/kit';
import { docFileName, emptyOrgDraft, filterOrgs, orgBody, type OrgDraft } from '../../utils/sections2';
import { fmtDate, fmtMoney, sanErrorInfo, sanErrorMessage, todayIso } from '../../utils/sanatorium';
import { parseOrgDuplicate, withForce } from '../../utils/guestsAudit';
import { confirmOrgDuplicate } from '../../components/GuestResolve';
import { PhoneField } from '../../components/sections1/shared';
import { useSingleFlight } from '../../simple/useSingleFlight';

export default function OrganizationsScreen() {
  const { t } = useTranslation();
  const [term, setTerm] = useState('');
  const q = useQuery(orgsQuery(useDebouncedValue(term), true));
  const del = useDeleteOrganization();
  const confirmDelete = useConfirmDelete();
  const [edit, setEdit] = useState<Organization | 'new' | null>(null);
  const [invoice, setInvoice] = useState<Organization | null>(null);
  const [active, setActive] = useState<boolean | null>(null);
  const sel = useSelection(`${term}|${active}`);
  return (
    <SectionScreen title={t('sanatorium.s2.organizations')} feature="documents" roles={['registrar']} testID="san-orgs-screen" refreshing={q.isRefetching} onRefresh={() => void q.refetch()} onAdd={() => setEdit('new')} addLabel={t('sanatorium.s2.addOrg')}>
      <SearchField testID="org-search" value={term} onChangeText={setTerm} placeholder={t('sanatorium.s2.searchOrg')} />
      <ChipWrap
        testID="org-active-filter"
        options={[{ value: 'on', label: t('sanatorium.s2.active') }, { value: 'off', label: t('sanatorium.s2.inactive') }]}
        isOn={(v) => (v === 'on' ? active === true : active === false)}
        onToggle={(v) => setActive(v === 'on' ? (active === true ? null : true) : active === false ? null : false)}
      />
      <BulkToolbar entity="organizations" sel={sel} allIds={filterOrgs(q.data ?? [], active).map((o) => o.id)} filter={{ q: term.trim() }} exportIds={active === null ? null : filterOrgs(q.data ?? [], active).map((o) => o.id)} />
      <QueryBlock query={q}>
        {(all) => {
          const list = filterOrgs(all, active);
          return list.length === 0 ? (
            <EmptyState title={t('sanatorium.s2.noOrgs')} />
          ) : (
            <View style={styles.stack}>
              {list.map((o) => (
                <Card key={o.id} testID={`org-${o.id}`}>
                  <View style={styles.head}>
                    <RowBox sel={sel} id={o.id} testID={`org-check-${o.id}`} />
                    <Text variant="heading" style={styles.flex}>{o.name}</Text>
                    {!o.is_active && <Badge label={t('sanatorium.s2.inactive')} tone="warning" />}
                  </View>
                  <Text variant="caption" tone="muted">{[o.tin ? `${t('sanatorium.s2.tin')}: ${o.tin}` : null, o.contract_no ? `${t('sanatorium.s2.contractNo')}: ${o.contract_no}${o.contract_date ? ` · ${fmtDate(o.contract_date)}` : ''}` : null].filter(Boolean).join(' · ')}</Text>
                  {!!(o.price_per_day || o.price_per_day_treatment) && <Text variant="caption" tone="muted" testID={`org-price-${o.id}`}>{t('sanatorium.price.orgList', { without: fmtMoney(o.price_per_day), with: fmtMoney(o.price_per_day_treatment) })}</Text>}
                  {!!(o.contact_person || o.contact_phone) && <Text variant="caption" tone="muted" testID={`org-contact-${o.id}`}>{[o.contact_person, o.contact_phone].filter(Boolean).join(' · ')}</Text>}
                  <View style={styles.actions}>
                    <Button testID={`org-invoice-${o.id}`} label={t('sanatorium.s2.invoice')} size="sm" variant="soft" icon="doc" onPress={() => setInvoice(o)} />
                    <RowTools testID={`org-tools-${o.id}`} onEdit={() => setEdit(o)} onDelete={() => void confirmDelete(t('sanatorium.s2.deleteOrg'), () => del.mutateAsync(o.id))} />
                  </View>
                </Card>
              ))}
            </View>
          );
        }}
      </QueryBlock>
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? t('sanatorium.s2.addOrg') : t('sanatorium.s2.editOrg')} scroll>
        {edit && <OrgForm key={edit === 'new' ? 'new' : edit.id} org={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      </Sheet>
      <Sheet visible={!!invoice} onClose={() => setInvoice(null)} title={t('sanatorium.s2.invoice')} scroll>
        {invoice && <InvoiceView org={invoice} />}
      </Sheet>
    </SectionScreen>
  );
}

function OrgForm({ org, onClose }: { org: Organization | null; onClose: () => void }) {
  const { t } = useTranslation();
  const sp = useSpeech(org?.id);
  const save = useSaveOrganization();
  const [d, setD] = useState<OrgDraft>(() =>
    org
      ? { name: org.name, tin: org.tin ?? '', address: org.address ?? '', bankName: org.bank_name ?? '', bankAccount: org.bank_account ?? '', bankMfo: org.bank_mfo ?? '', contactPerson: org.contact_person ?? '', contactPhone: org.contact_phone ?? '', contractNo: org.contract_no ?? '', contractDate: org.contract_date, note: org.note ?? '', active: org.is_active,
          price: org.price_per_day ? String(Number(org.price_per_day)) : '', priceTreatment: org.price_per_day_treatment ? String(Number(org.price_per_day_treatment)) : '' }
      : emptyOrgDraft(),
  );
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<OrgDraft>) => setD((x) => ({ ...x, ...p }));
  const flight = useSingleFlight();
  const submit = () => flight.run(async () => {
    const r = orgBody(d);
    if (!r.ok) return setError(t(r.error));
    const send = async (body: Record<string, unknown>): Promise<void> => {
      try {
        await save.mutateAsync({ id: org?.id, body });
        toast.success(t('sanatorium.saved'));
        onClose();
      } catch (e) {
        const info = sanErrorInfo(e);
        // The same tax number or name already exists: ask, then send the same body with `force`.
        if (info.code === 'duplicate_organization' && (await confirmOrgDuplicate(parseOrgDuplicate(info.params)))) return send(withForce(body));
        setError(sanErrorMessage(e, t('errors.generic')));
      }
    };
    await send(r.body);
  });
  return (
    <View testID="org-form">
      <FormInput label={t('sanatorium.s2.orgName')} value={d.name} onChangeText={(v) => set({ name: v })} required testID="og-name" />
      <FormInput label={t('sanatorium.s2.tin')} value={d.tin} onChangeText={(v) => set({ tin: v })} keyboardType="number-pad" maxLength={14} testID="og-tin" />
      <FormInput label={t('sanatorium.address')} value={d.address} onChangeText={(v) => set({ address: v })} multiline testID="og-address" />
      <FormInput label={t('sanatorium.s2.bankName')} value={d.bankName} onChangeText={(v) => set({ bankName: v })} testID="og-bank" />
      <FormInput label={t('sanatorium.s2.bankAccount')} value={d.bankAccount} onChangeText={(v) => set({ bankAccount: v })} keyboardType="number-pad" testID="og-account" />
      <FormInput label={t('sanatorium.s2.bankMfo')} value={d.bankMfo} onChangeText={(v) => set({ bankMfo: v })} keyboardType="number-pad" testID="og-mfo" />
      <FormInput label={t('sanatorium.s2.contactPerson')} value={d.contactPerson} onChangeText={(v) => set({ contactPerson: v })} testID="og-person" />
      <PhoneField label={t('sanatorium.s2.contactPhone')} value={d.contactPhone} onChange={(v) => set({ contactPhone: v })} testID="og-phone" />
      <FormInput label={t('sanatorium.s2.contractNo')} value={d.contractNo} onChangeText={(v) => set({ contractNo: v })} testID="og-contract" />
      <DateField label={t('sanatorium.s2.contractDate')} value={d.contractDate} onChange={(v) => set({ contractDate: v })} testID="og-contract-date" />
      <Text variant="label">{t('sanatorium.price.orgTitle')}</Text>
      <Text variant="caption" tone="muted">{t('sanatorium.price.orgHint')}</Text>
      <FormInput label={t('sanatorium.price.orgPrice')} value={d.price ?? ''} onChangeText={(v) => set({ price: v })} keyboardType="decimal-pad" testID="og-price" />
      <FormInput label={t('sanatorium.price.orgPriceTreatment')} value={d.priceTreatment ?? ''} onChangeText={(v) => set({ priceTreatment: v })} keyboardType="decimal-pad" testID="og-price-treatment" />
      <MicInput speech={sp} field="note" label={t('sanatorium.notes')} value={d.note} onChangeText={(v) => set({ note: v })} multiline />
      <SwitchRow label={t('sanatorium.s2.active')} value={d.active} onChange={(v) => set({ active: v })} testID="og-active" />
      <ErrorLine message={error} testID="og-error" />
      <Button testID="og-save" label={t('common.save')} full disabled={sp.speaking > 0} loading={save.isPending} onPress={() => void submit()} />
    </View>
  );
}

function InvoiceView({ org }: { org: Organization }) {
  const { t } = useTranslation();
  const [from, setFrom] = useState<string>(dayjs().startOf('month').format('YYYY-MM-DD'));
  const [to, setTo] = useState<string>(todayIso());
  const q = useQuery(invoiceQuery(org.id, from, to));
  return (
    <View testID="org-invoice-sheet">
      <Text variant="heading">{org.name}</Text>
      <DateField label={t('sanatorium.dateFrom')} value={from} onChange={setFrom} testID="inv-from" />
      <DateField label={t('sanatorium.dateTo')} value={to} onChange={setTo} testID="inv-to" />
      {to < from ? <ErrorLine message={t('sanatorium.errors.invalid_period')} /> : (
        <QueryBlock query={q}>
          {(inv) => (
            <View>
              {inv.invoice !== undefined && (
                inv.invoice
                  ? <Text variant="body" weight="600" testID="inv-number">{t('sanatorium.money.invNumber', { number: inv.invoice.number, date: fmtDate(inv.invoice.issued_at) })}</Text>
                  : <Text variant="caption" tone="muted" testID="inv-number-later">{t('sanatorium.money.invNumberLater')}</Text>
              )}
              {inv.rows.some((r) => r.stay_nights != null) && <Text variant="caption" tone="muted">{t('sanatorium.money.invNights')}</Text>}
              {inv.rows.length === 0 && <Text variant="body" tone="muted">{t('sanatorium.s2.noInvoiceRows')}</Text>}
              {inv.rows.map((r) => (
                <ListRow
                  key={r.stay_id}
                  testID={`inv-row-${r.stay_id}`}
                  title={`${r.no}. ${r.guest}`}
                  subtitle={`${r.room ? `${t('sanatorium.room')} ${r.room} · ` : ''}${fmtDate(r.bill_from ?? r.planned_from)} → ${fmtDate(r.bill_to ?? r.planned_to)} (${r.stay_nights != null ? `${r.nights} / ${r.stay_nights}` : r.nights})`}
                  below={<Text variant="caption" tone="muted">{`${r.discount ? `${r.discount} · ` : ''}${t('sanatorium.s2.accommodationTotal')}: ${fmtMoney(r.accommodation)} · ${t('sanatorium.s2.servicesTotal')}: ${fmtMoney(r.services)} · ${t('sanatorium.paidAmount')}: ${fmtMoney(r.paid)}`}</Text>}
                  right={<Text variant="body">{fmtMoney(r.total)}</Text>}
                />
              ))}
              <ListRow title={t('sanatorium.s2.accommodationTotal')} right={<Text variant="body" testID="inv-accommodation">{fmtMoney(inv.accommodation_total)}</Text>} />
              <ListRow title={t('sanatorium.s2.servicesTotal')} right={<Text variant="body">{fmtMoney(inv.services_total)}</Text>} />
              <ListRow title={t('sanatorium.total')} right={<Text variant="heading" testID="inv-total">{fmtMoney(inv.grand_total)}</Text>} />
              <ListRow title={t('sanatorium.paidAmount')} right={<Text variant="body" testID="inv-paid">{fmtMoney(inv.paid_amount)}</Text>} />
              <ListRow title={t('sanatorium.debt')} right={<Text variant="heading" testID="inv-debt">{fmtMoney(inv.debt)}</Text>} />
              <View style={styles.actions}>
                <DownloadButton testID="inv-pdf" label="PDF" format="pdf" url={SANATORIUM_ORG_INVOICE_FILE(org.id)} params={{ start: from, end: to, format: 'pdf' }} filename={docFileName('org-invoice', org.id, 'pdf')} onSaved={() => void q.refetch()} />
                <DownloadButton testID="inv-docx" label="DOCX" format="docx" url={SANATORIUM_ORG_INVOICE_FILE(org.id)} params={{ start: from, end: to, format: 'docx' }} filename={docFileName('org-invoice', org.id, 'docx')} onSaved={() => void q.refetch()} />
              </View>
            </View>
          )}
        </QueryBlock>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  flex: { flex: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'center' },
});
