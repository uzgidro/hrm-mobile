// Where this account is signed in (web v2 ProfileSessions): close a session on another device.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { AccessDenied } from '@/components/AccessDenied';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Screen, Skeleton, Text } from '@/ui';
import { sessionsQuery, useRevokeSession } from '../api/sessions';
import { canSeeSessions, deviceLabel, lastActive, visibleSessions, type SessionRow } from '../utils/sessions';

export default function SessionsScreen() {
  const { t } = useTranslation();
  const allowed = canSeeSessions(useAuthStore((s) => s.user));
  const list = useQuery({ ...sessionsQuery(), enabled: allowed });
  const revoke = useRevokeSession();
  if (!allowed) return <AccessDenied title={t('profile.sessions.title')} />;
  const { rows, hidden } = visibleSessions(list.data ?? []);

  const close = async (r: SessionRow) => {
    const ok = await confirm({
      title: t('profile.sessions.close'),
      message: deviceLabel(r),
      confirmLabel: t('profile.sessions.close'),
      cancelLabel: t('common.cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await revoke.mutateAsync(r.id);
      toast.success(t('profile.sessions.closed'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('profile.sessions.closeFailed')));
    }
  };

  return (
    <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()} testID="sessions-screen">
      <PageHeader title={t('profile.sessions.title')} />
      <View style={styles.list}>
        {list.isError && !list.data ? (
          <ErrorState onRetry={() => list.refetch()} />
        ) : list.isPending ? (
          <Skeleton height={220} />
        ) : rows.length === 0 ? (
          <EmptyState title={t('profile.sessions.empty')} />
        ) : (
          rows.map((r) => {
            const seen = lastActive(r.last_active);
            return (
              <Card key={r.id} testID={`session-${r.id}`}>
                <View style={styles.body}>
                  <View style={styles.head}>
                    <Text variant="label" style={styles.flex}>
                      {deviceLabel(r)}
                    </Text>
                    {!!r.is_current && <Badge label={t('profile.sessions.current')} tone="success" />}
                  </View>
                  <Text variant="caption" tone="subtle">
                    {[r.ip_address, r.location].filter(Boolean).join(' · ') || '—'}
                  </Text>
                  {!!seen && (
                    <Text variant="caption" tone="subtle">
                      {t('profile.sessions.lastSeen', { when: seen })}
                    </Text>
                  )}
                  {!r.is_current && (
                    <Button
                      testID={`session-close-${r.id}`}
                      label={t('profile.sessions.close')}
                      icon="logout"
                      variant="dangerGhost"
                      loading={revoke.isPending && revoke.variables === r.id}
                      disabled={revoke.isPending}
                      onPress={() => void close(r)}
                    />
                  )}
                </View>
              </Card>
            );
          })
        )}
        {hidden > 0 && (
          <Text variant="caption" tone="subtle">
            {t('profile.sessions.more', { count: hidden })}
          </Text>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: 10 },
  body: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  flex: { flex: 1 },
});
