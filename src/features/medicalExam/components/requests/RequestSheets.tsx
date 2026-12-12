// The three sheets of the branch-request flow: send (HR), accept and reject (clinic desk).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { DatePickerModal } from '@/components/DatePicker';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { Button, SelectField, Sheet, Text } from '@/ui';
import { useAcceptRequest, useCreateRequest, useRejectRequest } from '../../api/mutations';
import { requestCampaignsQuery } from '../../api/queries';
import {
  DEFAULT_HOUR,
  MAX_DAYS,
  MAX_REASON,
  MIN_REASON,
  dayCount,
  workDayCount,
  defaultAcceptDays,
  freeBranches,
  isValidHour,
  perDay,
  pickableCampaigns,
  type ExamRequest,
  type RequestBranch,
} from '../../utils/requests';

const ISO = 'YYYY-MM-DD';
const fmt = (iso: string | null) => (iso ? dayjs(iso).format('DD.MM.YYYY') : undefined);
const opt = (s: string): string | null => (s.trim() ? s.trim() : null);

/** A date field backed by the calendar modal; mounted per opening so it always starts from the value. */
function DateRow({ label, value, onChange, min, testID }: { label: string; value: string | null; onChange: (iso: string) => void; min?: string; testID?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <SelectField label={label} value={fmt(value)} placeholder="—" icon="calendar" onPress={() => setOpen(true)} testID={testID} />
      {open && <DatePickerModal visible value={value} min={min} title={label} onConfirm={onChange} onClose={() => setOpen(false)} />}
    </>
  );
}

function ErrorLine({ message, testID }: { message: string | null; testID?: string }) {
  if (!message) return null;
  return (
    <Text variant="label" tone="danger" testID={testID}>
      {message}
    </Text>
  );
}

// ─────────────────────────────── send (HR) ───────────────────────────────

export function RequestFormSheet({ visible, branches, onClose }: { visible: boolean; branches: RequestBranch[]; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={visible} onClose={onClose} title={t('medicalRequest.newTitle')} scroll>
      {visible && <RequestForm branches={branches} onClose={onClose} />}
    </Sheet>
  );
}

function RequestForm({ branches, onClose }: { branches: RequestBranch[]; onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateRequest();
  const free = freeBranches(branches);
  // Preselect only when there is nothing to choose between.
  const [branchId, setBranchId] = useState<number | null>(free.length === 1 ? free[0]!.id : null);
  const [pickBranch, setPickBranch] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const today = dayjs().format(ISO);
  const rangeBad = !!from && !!to && to < from;
  const chosen = branches.find((b) => b.id === branchId);

  const submit = async () => {
    if (branchId == null || rangeBad) return;
    setError(null);
    try {
      await create.mutateAsync({ organization_branch_id: branchId, preferred_from: from, preferred_to: to ?? from, note: opt(note) });
      toast.success(t('medicalRequest.sent'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form} testID="medreq-form">
      <Text variant="caption" tone="muted">
        {t('medicalRequest.newHint')}
      </Text>
      <SelectField
        label={t('medicalRequest.fieldBranch')}
        value={chosen?.name}
        placeholder={t('medicalRequest.pickBranch')}
        onPress={() => setPickBranch(true)}
        testID="medreq-branch"
      />
      <PickerModal
        visible={pickBranch}
        title={t('medicalRequest.fieldBranch')}
        avatars={false}
        selected={branchId}
        disabledValues={branches.filter((b) => b.has_open_request).map((b) => b.id)}
        options={branches.map((b) => ({
          value: b.id,
          label: b.name,
          subLabel: b.has_open_request ? t('medicalRequest.branchWaiting') : b.employee_count != null ? t('medicalRequest.branchPeople', { n: b.employee_count }) : undefined,
        }))}
        onClose={() => setPickBranch(false)}
        onSelect={(id) => {
          setBranchId(id);
          setPickBranch(false);
        }}
      />
      <DateRow label={t('medicalRequest.fieldPreferredFrom')} value={from} min={today} onChange={(d) => { setFrom(d); if (to && to < d) setTo(d); }} testID="medreq-pref-from" />
      <DateRow label={t('medicalRequest.fieldPreferredTo')} value={to} min={from ?? today} onChange={setTo} testID="medreq-pref-to" />
      <FormInput label={t('medicalRequest.fieldNote')} value={note} onChangeText={setNote} placeholder={t('medicalRequest.fieldNoteHint')} multiline testID="medreq-note" />
      <ErrorLine message={error} testID="medreq-form-error" />
      <Button testID="medreq-send" label={t('medicalRequest.send')} full loading={create.isPending} disabled={branchId == null || rangeBad} onPress={() => void submit()} />
    </View>
  );
}

// ───────────────────────────── accept (desk) ─────────────────────────────

export function AcceptSheet({ request, onClose }: { request: ExamRequest | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!request} onClose={onClose} title={request ? t('medicalRequest.acceptTitle', { branch: request.branch.name ?? '' }) : undefined} scroll>
      {request && <AcceptForm key={request.id} request={request} onClose={onClose} />}
    </Sheet>
  );
}

function AcceptForm({ request, onClose }: { request: ExamRequest; onClose: () => void }) {
  const { t } = useTranslation();
  const accept = useAcceptRequest();
  const campaigns = useQuery(requestCampaignsQuery());
  const initial = defaultAcceptDays(request);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [hour, setHour] = useState(DEFAULT_HOUR);
  const [campaignId, setCampaignId] = useState<number | null>(null);
  const [pickCampaign, setPickCampaign] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const { colors: c } = useTheme();
  const days = dayCount(from, to);
  const workDays = workDayCount(from, to);
  const tooLong = days > MAX_DAYS;
  const hourOk = isValidHour(hour);
  const today = dayjs().format(ISO);
  const open = pickableCampaigns(campaigns.data);
  const campaign = open.find((x) => x.id === campaignId);

  const submit = async () => {
    if (!days || tooLong || !hourOk) return;
    setError(null);
    try {
      const res = await accept.mutateAsync({
        id: request.id,
        body: { date_from: from, date_to: to, start_time: hour.trim(), campaign_id: campaignId, note: opt(note) },
      });
      toast.success(t('medicalRequest.acceptedToast', { n: res.planned_count ?? 0 }));
      if (res.skipped) toast.info(t('medicalRequest.skippedToast', { n: res.skipped }));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form} testID="medreq-accept-form">
      <Text variant="caption" tone="muted">
        {t('medicalRequest.acceptHint')}
      </Text>
      <DateRow label={t('medicalRequest.fieldFrom')} value={from} min={today} onChange={(d) => { setFrom(d); if (to < d) setTo(d); }} testID="medreq-from" />
      <DateRow label={t('medicalRequest.fieldTo')} value={to} min={from} onChange={setTo} testID="medreq-to" />
      <FormInput
        label={t('medicalRequest.fieldHour')}
        value={hour}
        onChangeText={setHour}
        placeholder={DEFAULT_HOUR}
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={hourOk ? undefined : ' '}
        testID="medreq-hour"
      />
      <Text variant="caption" tone="subtle">
        {t('medicalRequest.fieldHourHint')}
      </Text>
      {tooLong && (
        <Text variant="label" tone="danger" testID="medreq-too-long">
          {t('medicalRequest.tooLong')}
        </Text>
      )}
      {days > 0 && !tooLong && (
        <View style={[styles.split, { backgroundColor: c.brandSoft }]}>
          <Text variant="label" style={{ color: c.brandStrong }} testID="medreq-split">
            {t('medicalRequest.split', { people: request.employee_count, days: workDays, perDay: perDay(request.employee_count, workDays) })}
          </Text>
        </View>
      )}
      <SelectField label={t('medicalRequest.fieldCampaign')} value={campaign?.name ?? t('medicalRequest.campaignAuto')} onPress={() => setPickCampaign(true)} testID="medreq-campaign" />
      <Text variant="caption" tone="subtle">
        {t('medicalRequest.fieldCampaignHint')}
      </Text>
      <PickerModal
        visible={pickCampaign}
        title={t('medicalRequest.fieldCampaign')}
        avatars={false}
        loading={campaigns.isPending}
        selected={campaignId ?? 0}
        options={[{ value: 0, label: t('medicalRequest.campaignAuto') }, ...open.map((x) => ({ value: x.id, label: x.name }))]}
        onClose={() => setPickCampaign(false)}
        onSelect={(id) => {
          setCampaignId(id === 0 ? null : id);
          setPickCampaign(false);
        }}
      />
      <FormInput label={t('medicalRequest.fieldAnswerNote')} value={note} onChangeText={setNote} placeholder={t('medicalRequest.fieldAnswerNoteHint')} multiline testID="medreq-answer-note" />
      <ErrorLine message={error} testID="medreq-accept-error" />
      <Button testID="medreq-accept-save" label={t('medicalRequest.accept')} full loading={accept.isPending} disabled={!days || tooLong || !hourOk} onPress={() => void submit()} />
    </View>
  );
}

// ───────────────────────────── reject (desk) ─────────────────────────────

export function RejectSheet({ request, onClose }: { request: ExamRequest | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Sheet visible={!!request} onClose={onClose} title={request ? t('medicalRequest.rejectTitle', { branch: request.branch.name ?? '' }) : undefined} scroll>
      {request && <RejectForm key={request.id} request={request} onClose={onClose} />}
    </Sheet>
  );
}

function RejectForm({ request, onClose }: { request: ExamRequest; onClose: () => void }) {
  const { t } = useTranslation();
  const reject = useRejectRequest();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ok = reason.trim().length >= MIN_REASON;

  const submit = async () => {
    if (!ok) return;
    setError(null);
    try {
      await reject.mutateAsync({ id: request.id, reason: reason.trim() });
      toast.success(t('medicalRequest.rejectedToast'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.form} testID="medreq-reject-form">
      <FormInput label={t('medicalRequest.fieldReason')} value={reason} onChangeText={setReason} placeholder={t('medicalRequest.fieldReasonHint')} multiline maxLength={MAX_REASON} required testID="medreq-reason" />
      <ErrorLine message={error} testID="medreq-reject-error" />
      <Button testID="medreq-reject-save" label={t('medicalRequest.reject')} variant="danger" full loading={reject.isPending} disabled={!ok} onPress={() => void submit()} />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 8, paddingBottom: 8 },
  split: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
});
