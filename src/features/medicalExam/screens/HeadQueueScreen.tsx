// Head doctor's pile (web v2 «Bosh shifokor xulosasi»): who waits for the signature, by visit status.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { AccessDenied } from '@/components/AccessDenied';
import { getApiErrorMessage } from '@/api/errors';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { useAuthStore } from '@/store/authStore';
import {
  Avatar, Badge, Button, Card, EmptyState, ErrorState, ListRow, LoadingView, PageHeader, Screen, SearchField,
  Segmented, Text,
} from '@/ui';
import { canAccessPage } from '@/utils/roles';
import { headQueueQuery } from '../api/head';
import { filterCount, HEAD_FILTERS, type HeadFilter } from '../utils/head';
import { routeProgress, visitTone } from '../utils/medicalExam';
import { personLine } from '../utils/reception';

export default function HeadQueueScreen() {
  const { t } = useTranslation();
  const allowed = canAccessPage(useAuthStore((s) => s.user), 'medicalHead');
  const [filter, setFilter] = useState<HeadFilter>('awaiting_head');
  const [term, setTerm] = useState('');
  const search = useDebouncedValue(term);
  const q = useInfiniteQuery({ ...headQueueQuery(filter, search), enabled: allowed });

  if (!allowed) return <AccessDenied title={t('medicalExam.head.title')} />;

  const rows = q.data?.pages.flatMap((p) => p.items) ?? [];
  const counts = q.data?.pages[0]?.counts ?? {};
  // The server answers with no counts at all when there is no open campaign.
  const noCampaign = !!q.data && Object.keys(counts).length === 0;
  const emptyPile = filter === 'awaiting_head' && !search.trim();

  return (
    <Screen refreshing={q.isRefetching && !q.isFetchingNextPage} onRefresh={() => void q.refetch()} testID="head-queue-screen">
      <PageHeader title={t('medicalExam.head.title')} subtitle={t('medicalExam.head.subtitle')} />
      <View style={styles.stack}>
        <Segmented<HeadFilter>
          testID="head-filter"
          value={filter}
          onChange={setFilter}
          options={HEAD_FILTERS.map((f) => ({
            value: f,
            label: f === 'all' ? t('medicalExam.head.filterAll') : t(`medicalExam.visitStatus.${f}`),
            count: filterCount(counts, f),
          }))}
        />
        <SearchField testID="head-search" value={term} onChangeText={setTerm} placeholder={t('medicalExam.head.searchPlaceholder')} />
        {q.isPending && <LoadingView rows={4} />}
        {q.isError && !q.data && (
          <ErrorState message={getApiErrorMessage(q.error, t('errors.generic'))} onRetry={() => void q.refetch()} />
        )}
        {q.data && rows.length === 0 && (
          <Card>
            <EmptyState
              title={t(noCampaign ? 'medicalExam.head.noCampaign' : emptyPile ? 'medicalExam.head.pileEmpty' : 'medicalExam.head.nothingFound')}
              message={!noCampaign && emptyPile ? t('medicalExam.head.pileEmptyHint') : undefined}
            />
          </Card>
        )}
        {rows.map(({ employee: p, visit: v }) => (
          <ListRow
            key={v.id}
            testID={`head-row-${v.id}`}
            pressable
            title={p.legal_name || `#${p.id}`}
            titleLines={2}
            subtitle={personLine(p)}
            left={<Avatar name={p.legal_name || '?'} thumb={p.photo_thumb_path} size={44} />}
            below={
              <View style={styles.meta}>
                <Badge label={t(`medicalExam.visitStatus.${v.status}`)} tone={visitTone(v.status)} />
                <Text variant="caption" tone="muted">
                  {t('medicalExam.head.progress', routeProgress(v))}
                </Text>
                {v.status === 'awaiting_head' && !!v.completed_at && (
                  <Text variant="caption" tone="muted">
                    {t('medicalExam.head.waitingFor', { time: dayjs(v.completed_at).format('DD.MM HH:mm') })}
                  </Text>
                )}
              </View>
            }
            onPress={() => router.push({ pathname: '/medical-head-visit', params: { id: String(v.id) } })}
          />
        ))}
        {q.hasNextPage && (
          <Button
            testID="head-more"
            label={t('medicalExam.head.more')}
            variant="soft"
            loading={q.isFetchingNextPage}
            onPress={() => void q.fetchNextPage()}
          />
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10, paddingBottom: 24 },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
});
