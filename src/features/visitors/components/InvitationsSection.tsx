// The guest's invitations (web v2 InvitationsPanel): a time window with a QR pass; the host marks
// the guest received and then gone.
import React, { useState } from 'react';
import { Image, Share, StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { DateTimePickerModal } from '@/components/DateTimePicker';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, ErrorState, SelectField, Sheet, Skeleton, Text } from '@/ui';
import { isHttpUrl } from '@/utils/safeUrl';
import {
  invitationsQuery,
  useCreateInvitation,
  useDeleteInvitation,
  useInvitationAction,
  type InvitationAction,
} from '../api/invitations';
import {
  buildInvitationBody,
  canCreateInvitation,
  invitationActions,
  invitationState,
  type Invitation,
  type InvitationState,
} from '../utils/invitations';

const TONE: Record<InvitationState, 'neutral' | 'success' | 'danger' | 'info'> = {
  finished: 'neutral',
  accepted: 'success',
  expired: 'danger',
  open: 'info',
};
const fmt = (v?: string | null) => (v ? dayjs(v).format('DD.MM.YYYY HH:mm') : '—');

export function InvitationsSection({ visitorId, visitorName }: { visitorId: number; visitorName: string }) {
  const { t } = useTranslation();
  const canCreate = canCreateInvitation(useAuthStore((s) => s.user));
  const list = useQuery(invitationsQuery(visitorId));
  const action = useInvitationAction();
  const remove = useDeleteInvitation();
  const [adding, setAdding] = useState(false);
  const [qr, setQr] = useState<Invitation | null>(null);

  const run = async (inv: Invitation, kind: InvitationAction, done: string) => {
    try {
      const next = await action.mutateAsync({ id: inv.id, action: kind });
      toast.success(done);
      if (kind === 'generate-qr' && next?.qr_path) setQr(next);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  const ask = async (inv: Invitation, label: string, act: () => Promise<void>, destructive = false) => {
    const ok = await confirm({
      title: label,
      message: `${visitorName}, ${fmt(inv.valid_from)}`,
      confirmLabel: label,
      cancelLabel: t('common.cancel'),
      destructive,
    });
    if (ok) await act();
  };

  const del = async (id: number) => {
    try {
      await remove.mutateAsync(id);
      toast.success(t('visitors.invite.deleted'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  const busy = (id: number) =>
    (action.isPending && action.variables?.id === id) || (remove.isPending && remove.variables === id);

  return (
    <Card title={t('visitors.invite.title')} icon="idcard" tint="drop">
      <View style={styles.list}>
        {canCreate && (
          <Button testID="invite-add" label={t('visitors.invite.add')} icon="plus" variant="soft" full onPress={() => setAdding(true)} />
        )}
        {list.isError && !list.data ? (
          <ErrorState onRetry={() => list.refetch()} />
        ) : list.isPending ? (
          <Skeleton height={90} />
        ) : list.data.length === 0 ? (
          <EmptyState title={t('visitors.invite.empty')} message={t('visitors.invite.emptyHint')} />
        ) : (
          list.data.map((inv) => {
            const state = invitationState(inv);
            const can = invitationActions(inv);
            const note = inv.description || inv.invited_by_employee_name;
            return (
              <View key={inv.id} style={styles.item} testID={`invite-${inv.id}`}>
                <View style={styles.head}>
                  <Text variant="label" style={styles.flex}>
                    {fmt(inv.valid_from)} — {fmt(inv.valid_until)}
                  </Text>
                  <Badge label={t(`visitors.invite.state_${state}`)} tone={TONE[state]} />
                </View>
                {!!note && (
                  <Text variant="caption" tone="subtle">
                    {note}
                  </Text>
                )}
                <View style={styles.actions}>
                  <Button
                    testID={`invite-qr-${inv.id}`}
                    label={t(inv.qr_path ? 'visitors.invite.showQr' : 'visitors.invite.makeQr')}
                    icon="qr"
                    variant="soft"
                    disabled={busy(inv.id)}
                    onPress={() => (inv.qr_path ? setQr(inv) : void run(inv, 'generate-qr', t('visitors.invite.qrMade')))}
                  />
                  {can.accept && (
                    <Button
                      testID={`invite-accept-${inv.id}`}
                      label={t('visitors.invite.accept')}
                      icon="check"
                      disabled={busy(inv.id)}
                      onPress={() =>
                        void ask(inv, t('visitors.invite.accept'), () => run(inv, 'accept', t('visitors.invite.accepted')))
                      }
                    />
                  )}
                  {can.finish && (
                    <Button
                      testID={`invite-finish-${inv.id}`}
                      label={t('visitors.invite.finish')}
                      disabled={busy(inv.id)}
                      onPress={() =>
                        void ask(inv, t('visitors.invite.finish'), () => run(inv, 'finish', t('visitors.invite.finished')))
                      }
                    />
                  )}
                  <Button
                    testID={`invite-delete-${inv.id}`}
                    label={t('common.delete')}
                    icon="trash"
                    variant="dangerGhost"
                    disabled={busy(inv.id)}
                    onPress={() => void ask(inv, t('common.delete'), () => del(inv.id), true)}
                  />
                </View>
              </View>
            );
          })
        )}
      </View>
      {adding && <AddSheet visitorId={visitorId} onClose={() => setAdding(false)} />}
      {qr?.qr_path && (
        <Sheet visible onClose={() => setQr(null)} title={t('visitors.invite.qrTitle')} scroll>
          <View style={styles.qrBox}>
            <Image source={{ uri: qr.qr_path }} style={styles.qr} resizeMode="contain" accessibilityLabel={t('visitors.invite.qrTitle')} testID="invite-qr-image" />
            <Text variant="caption" tone="muted">
              {t('visitors.invite.qrHint')}
            </Text>
            <Button
              testID="invite-qr-share"
              label={t('visitors.qrShare')}
              full
              onPress={() => {
                if (!isHttpUrl(qr.qr_path)) return;
                void Share.share({
                  message: `${t('visitors.qrShareMessage', { name: visitorName })}\n${qr.qr_path}`,
                  url: qr.qr_path!,
                }).catch(() => {});
              }}
            />
          </View>
        </Sheet>
      )}
    </Card>
  );
}

function AddSheet({ visitorId, onClose }: { visitorId: number; onClose: () => void }) {
  const { t } = useTranslation();
  // Web default: from now, two hours long.
  const [from, setFrom] = useState(() => dayjs().toISOString());
  const [until, setUntil] = useState(() => dayjs().add(2, 'hour').toISOString());
  const [note, setNote] = useState('');
  const [picking, setPicking] = useState<'from' | 'until' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const create = useCreateInvitation();

  const submit = async () => {
    const r = buildInvitationBody(visitorId, from, until, note);
    if (!r.ok) return setError(t(r.error));
    try {
      await create.mutateAsync(r.body);
      toast.success(t('visitors.invite.created'));
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('visitors.invite.add')} scroll>
      <View style={styles.list}>
        <SelectField testID="invite-from" label={t('visitors.invite.from')} value={fmt(from)} icon="calendar" onPress={() => setPicking('from')} />
        <SelectField testID="invite-until" label={t('visitors.invite.until')} value={fmt(until)} icon="calendar" onPress={() => setPicking('until')} />
        <FormInput testID="invite-note" label={t('visitors.invite.note')} value={note} onChangeText={setNote} />
        {!!error && (
          <Text variant="label" tone="danger" testID="invite-error">
            {error}
          </Text>
        )}
        <Button testID="invite-save" label={t('common.save')} full loading={create.isPending} onPress={() => void submit()} />
      </View>
      <DateTimePickerModal
        visible={picking !== null}
        value={picking === 'until' ? until : from}
        title={t(picking === 'until' ? 'visitors.invite.until' : 'visitors.invite.from')}
        onConfirm={(v) => {
          (picking === 'until' ? setUntil : setFrom)(v);
          setError(null);
        }}
        onClose={() => setPicking(null)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  item: { gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1, minWidth: 160 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  qrBox: { alignItems: 'center', gap: 10 },
  // A QR code must stay on white to be readable in the dark theme.
  qr: { width: 240, height: 240, maxWidth: '100%', backgroundColor: 'white' },
});
