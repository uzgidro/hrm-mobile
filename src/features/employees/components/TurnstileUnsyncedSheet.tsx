// «Turniketga yozilmagan» (web v2 `TurnstileUnsyncedModal`), one person at a time.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { Button, EmptyState, ErrorState, ListRow, Sheet, Skeleton, Text } from '@/ui';
import { turnstileUnsyncedQuery } from '../api/accounts';
import { useTurnstileSync } from './useTurnstileSync';

export function TurnstileUnsyncedSheet({ branchId, onClose }: { branchId: number | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const q = useQuery(turnstileUnsyncedQuery(branchId));
  const sync = useTurnstileSync();
  const items = q.data?.items ?? [];

  return (
    <Sheet visible scroll onClose={onClose} title={t('employees.account.unsyncedTitle')}>
      <Text variant="body" tone="muted" style={styles.hint}>{t('employees.account.unsyncedHint')}</Text>
      {q.isError ? (
        <ErrorState message={getApiErrorMessage(q.error)} onRetry={() => void q.refetch()} />
      ) : q.isPending ? (
        <Skeleton height={160} />
      ) : items.length === 0 ? (
        <EmptyState title={t('employees.account.unsyncedEmpty')} />
      ) : (
        <View>
          {items.length < (q.data?.total ?? 0) && (
            <Text variant="caption" tone="subtle">
              {t('employees.account.unsyncedShown', { shown: items.length, total: q.data?.total })}
            </Text>
          )}
          {items.map((r) => {
            const name = r.legal_name || `#${r.id}`;
            return (
              <ListRow
                key={r.id}
                title={name}
                titleLines={2}
                subtitle={r.department || '—'}
                right={
                  r.has_pinfl ? (
                    <Button
                      label={t('employees.account.unsyncedSend')}
                      size="md"
                      variant="soft"
                      loading={sync.pendingId === r.id}
                      disabled={sync.pendingId !== null}
                      onPress={() => void sync.send(r.id, name)}
                      testID={`unsynced-send-${r.id}`}
                    />
                  ) : (
                    <Text variant="caption" tone="subtle">{t('employees.account.noPinfl')}</Text>
                  )
                }
              />
            );
          })}
        </View>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({ hint: { marginBottom: 8 } });
