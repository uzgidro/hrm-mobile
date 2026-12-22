// Permanent transfers from another branch that wait for this branch's HR (web v2
// `IncomingTransfers`). The person is still on the old branch, so no other list shows them.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { PickerModal } from '@/components/PickerModal';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { Avatar, Button, Card, ErrorState, SelectField, Sheet, Text } from '@/ui';
import { departmentOptionsQuery, jobPositionOptionsQuery } from '@/utils/employees';
import { useApproveTransfer, useRejectTransfer } from '../api/mutations';
import { incomingTransfersQuery, type IncomingTransfer } from '../api/queries';

const day = (d?: string | null) => (d ? dayjs(d).format('DD.MM.YYYY') : '—');
const nameOf = (r: IncomingTransfer) => r.employee?.legal_name || '—';

export function IncomingTransfers({ branchId }: { branchId: number | undefined }) {
  const { t } = useTranslation();
  const q = useQuery(incomingTransfersQuery(branchId));
  const [accepting, setAccepting] = useState<IncomingTransfer | null>(null);
  const [rejecting, setRejecting] = useState<IncomingTransfer | null>(null);
  const rows = q.data ?? [];

  if (q.isError && rows.length === 0) {
    return (
      <Card padded style={styles.card}>
        <ErrorState title={t('tempOrders.incomingError')} message={getApiErrorMessage(q.error)} onRetry={() => void q.refetch()} />
      </Card>
    );
  }
  // Nothing waiting (or still asking) — no block, as on the web.
  if (rows.length === 0) return null;

  return (
    <Card padded style={styles.card}>
      <Text variant="heading" testID="incoming-title">{t('tempOrders.incomingTitle', { total: rows.length })}</Text>
      <Text variant="caption" tone="muted">{t('tempOrders.incomingHint')}</Text>
      {rows.map((r) => {
        const place =
          [r.from_branch?.name, r.from_department?.name, r.from_job_position?.name].filter(Boolean).join(' · ') || '—';
        return (
          <View key={r.id} style={styles.row} testID={`incoming-${r.id}`}>
            <View style={styles.person}>
              <Avatar name={nameOf(r)} thumb={r.employee?.photo_thumb_path} size={36} />
              <View style={styles.flex}>
                <Text variant="label">{nameOf(r)}</Text>
                <Text variant="caption" tone="subtle">{t('tempOrders.incomingFrom', { place })}</Text>
                <Text variant="caption" tone="subtle">
                  {[day(r.start_date), r.description].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </View>
            <View style={styles.actions}>
              <Button label={t('tempOrders.accept')} onPress={() => setAccepting(r)} style={styles.flex} testID={`accept-${r.id}`} />
              <Button label={t('tempOrders.reject')} variant="dangerGhost" onPress={() => setRejecting(r)} style={styles.flex} testID={`reject-${r.id}`} />
            </View>
          </View>
        );
      })}
      {accepting && <AcceptSheet key={accepting.id} row={accepting} onClose={() => setAccepting(null)} />}
      {rejecting && <RejectSheet key={rejecting.id} row={rejecting} onClose={() => setRejecting(null)} />}
    </Card>
  );
}

function AcceptSheet({ row, onClose }: { row: IncomingTransfer; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  // The receiving branch's lists, not the one picked in the header.
  const target = row.transfer_to_branch?.id;
  const departments = useQuery({ ...departmentOptionsQuery(target), enabled: !!target });
  const positions = useQuery({ ...jobPositionOptionsQuery(target), enabled: !!target });
  const [dept, setDept] = useState<number | null>(null);
  const [pos, setPos] = useState<number | null>(null);
  const [picker, setPicker] = useState<'dept' | 'pos' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const approve = useApproveTransfer();

  const labelOf = (list: { id: number; name: string }[] | undefined, id: number | null) =>
    list?.find((x) => x.id === id)?.name;
  const failed = departments.isError || positions.isError;

  const submit = () => {
    if (!dept || !pos) return setError(t('tempOrders.postRequired'));
    setError(null);
    approve.mutate(
      { id: row.id, department_id: dept, job_position_id: pos },
      {
        onSuccess: () => {
          toast.success(t('tempOrders.accepted', { name: nameOf(row) }));
          onClose();
        },
        onError: (e) => setError(getApiErrorMessage(e, t('tempOrders.transferError'))),
      },
    );
  };

  return (
    <Sheet visible scroll onClose={onClose} title={t('tempOrders.acceptTitle')}>
      <View style={styles.form}>
        <Text variant="body">
          {t('tempOrders.acceptHint', { name: nameOf(row), date: day(row.start_date), branch: row.transfer_to_branch?.name ?? '—' })}
        </Text>
        <SelectField
          label={t('tempOrders.targetDepartment')}
          value={labelOf(departments.data, dept) ?? t('tempOrders.pick')}
          onPress={() => setPicker('dept')}
        />
        <SelectField
          label={t('tempOrders.targetPosition')}
          value={labelOf(positions.data, pos) ?? t('tempOrders.pick')}
          onPress={() => setPicker('pos')}
        />
        {failed && (
          <Button
            label={t('common.retry')}
            variant="soft"
            onPress={() => {
              void departments.refetch();
              void positions.refetch();
            }}
          />
        )}
        {error || failed ? (
          <Text variant="body" style={{ color: c.danger }}>{error ?? t('tempOrders.listsError')}</Text>
        ) : null}
        <Button label={t('tempOrders.accept')} onPress={submit} loading={approve.isPending} full testID="accept-confirm" />
      </View>
      <PickerModal
        visible={picker !== null}
        title={picker === 'pos' ? t('tempOrders.targetPosition') : t('tempOrders.targetDepartment')}
        avatars={false}
        loading={picker === 'pos' ? positions.isLoading : departments.isLoading}
        options={((picker === 'pos' ? positions.data : departments.data) ?? []).map((x) => ({ value: x.id, label: x.name }))}
        selected={picker === 'pos' ? pos : dept}
        onClose={() => setPicker(null)}
        onSelect={(v) => {
          if (picker === 'pos') setPos(v);
          else setDept(v);
          setError(null);
          setPicker(null);
        }}
      />
    </Sheet>
  );
}

function RejectSheet({ row, onClose }: { row: IncomingTransfer; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const reject = useRejectTransfer();

  const submit = () => {
    setError(null);
    reject.mutate(
      { id: row.id, reason },
      {
        onSuccess: () => {
          toast.success(t('tempOrders.rejected', { name: nameOf(row) }));
          onClose();
        },
        onError: (e) => setError(getApiErrorMessage(e, t('tempOrders.transferError'))),
      },
    );
  };

  return (
    <Sheet visible scroll onClose={onClose} title={t('tempOrders.rejectTitle')}>
      <View style={styles.form}>
        <Text variant="body">{t('tempOrders.rejectHint', { name: nameOf(row) })}</Text>
        <FormInput label={t('tempOrders.rejectReason')} value={reason} onChangeText={setReason} multiline maxLength={1000} testID="reject-reason" />
        {error ? <Text variant="body" style={{ color: c.danger }}>{error}</Text> : null}
        <Button label={t('tempOrders.reject')} variant="danger" onPress={submit} loading={reject.isPending} full testID="reject-confirm" />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  flex: { flex: 1, minWidth: 0 },
  row: { marginTop: 12, gap: 8 },
  person: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  actions: { flexDirection: 'row', gap: 8 },
  form: { gap: 12 },
});
