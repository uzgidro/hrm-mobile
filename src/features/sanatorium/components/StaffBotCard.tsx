// «Telegram botni ulash»: the employee connects their own Telegram to the sanatorium bot. On every home screen of
// the module, for every role (the management and an invited doctor too). Hidden while the bot has no token, the
// section is switched off, or the server is older than the app.
import React, { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { apiClient } from '@/api/client';
import { SANATORIUM_STAFF_LINK } from '@/api/urls';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Card, Sheet, Text } from '@/ui';
import { sanKeys } from '../api/queries';
import { isMissingEndpoint } from '../simple/utils';
import { fmtDateTime, sanErrorMessage } from '../utils/sanatorium';

export interface StaffLinkStatus { available: boolean; linked: boolean; name: string | null; linked_at: string | null }
interface StaffLink { url: string; expires_in: number }

const quiet = { skipErrorToast: true };
const KEY = [...sanKeys.all, 'staff-link'] as const;

const fetchStatus = async (): Promise<StaffLinkStatus | null> => {
  try {
    return (await apiClient.get<StaffLinkStatus>(SANATORIUM_STAFF_LINK)).data ?? null;
  } catch (e) {
    if (isMissingEndpoint(e)) return null;
    throw e;
  }
};
/** `waiting`: the person is in Telegram now, so ask every few seconds whether the link was used. */
export const staffLinkQuery = (waiting = false) =>
  queryOptions({ queryKey: KEY, queryFn: fetchStatus, staleTime: 60_000, retry: false, refetchInterval: waiting ? 3000 : false, meta: quiet });

export function StaffBotCard() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const q = useQuery(staffLinkQuery());
  if (!q.data?.available) return null;
  return (
    <>
      <Button testID="staff-bot" label={t(q.data.linked ? 'sanStaffBot.openOn' : 'sanStaffBot.connect')} variant="soft" icon="bell" full onPress={() => setOpen(true)} />
      <Sheet visible={open} onClose={() => setOpen(false)} title={t('sanStaffBot.title')} scroll>
        {open && <StaffBotPanel />}
      </Sheet>
    </>
  );
}

function StaffBotPanel() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  // `was` = the link there was before: a new phone is a new time, even for the same person.
  const [link, setLink] = useState<(StaffLink & { until: number; was: string | null }) | null>(null);
  const [expired, setExpired] = useState(false);
  const q = useQuery(staffLinkQuery(!!link && !expired));
  const create = useMutation({ meta: quiet, mutationFn: () => apiClient.post<StaffLink>(SANATORIUM_STAFF_LINK).then((r) => r.data) });
  const remove = useMutation({ meta: quiet, mutationFn: () => apiClient.delete(SANATORIUM_STAFF_LINK), onSuccess: () => qc.invalidateQueries({ queryKey: KEY }) });
  const s = q.data;
  const at = s?.linked ? s.linked_at : null;

  useEffect(() => {
    if (!link) return undefined;
    const timer = setTimeout(() => setExpired(true), Math.max(0, link.until - Date.now()));
    return () => clearTimeout(timer);
  }, [link]);
  useEffect(() => {
    if (!link || !at || at === link.was) return;
    setLink(null);
    toast.success(t('sanStaffBot.linked'));
  }, [link, at, t]);

  const openTelegram = (url: string) => { void Linking.openURL(url).catch(() => toast.error(t('sanStaffBot.noTelegram'))); };
  const start = async () => {
    try {
      const x = await create.mutateAsync();
      setExpired(false);
      setLink({ ...x, until: Date.now() + x.expires_in * 1000, was: at });
      openTelegram(x.url);
    } catch (e) {
      toast.error(sanErrorMessage(e, t('errors.generic')));
    }
  };
  const unlink = async () => {
    const ok = await confirm({ title: t('sanStaffBot.unlinkTitle'), message: t('sanStaffBot.unlinkText'), confirmLabel: t('sanStaffBot.unlink'), cancelLabel: t('common.cancel'), destructive: true });
    if (!ok) return;
    try {
      await remove.mutateAsync();
      setLink(null);
      toast.success(t('sanStaffBot.unlinked'));
    } catch (e) {
      toast.error(sanErrorMessage(e, t('errors.generic')));
    }
  };

  return (
    <View style={styles.stack}>
      <Text tone="muted">{t('sanStaffBot.lead')}</Text>
      {s?.linked && (
        <Card testID="staff-bot-linked">
          <Text variant="title">{t('sanStaffBot.connected')}</Text>
          <Text>{`${t('sanStaffBot.account')}: ${s.name || t('sanStaffBot.unknownName')}`}</Text>
          <Text>{`${t('sanStaffBot.since')}: ${fmtDateTime(s.linked_at)}`}</Text>
          <Text variant="caption" tone="muted">{t('sanStaffBot.notYou')}</Text>
        </Card>
      )}
      {link && !expired ? (
        <View style={styles.stack} testID="staff-bot-waiting">
          <Text>{t('sanStaffBot.pressStart')}</Text>
          <Text variant="caption" tone="muted">{t('sanStaffBot.once')}</Text>
          <Button testID="staff-bot-open" label={t('sanStaffBot.openTelegram')} icon="bell" full onPress={() => openTelegram(link.url)} />
        </View>
      ) : (
        <>
          {link && expired && <Text tone="muted">{t('sanStaffBot.expired')}</Text>}
          <Button testID="staff-bot-connect" label={t(link && expired ? 'sanStaffBot.again' : s?.linked ? 'sanStaffBot.replace' : 'sanStaffBot.connect')}
            variant={s?.linked ? 'soft' : 'primary'} icon="bell" full loading={create.isPending} onPress={() => void start()} />
          {s?.linked && <Text variant="caption" tone="muted">{t('sanStaffBot.replaceHint')}</Text>}
        </>
      )}
      {s?.linked && <Button testID="staff-bot-unlink" label={t('sanStaffBot.unlink')} variant="dangerGhost" full loading={remove.isPending} onPress={() => void unlink()} />}
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: 12 } });
