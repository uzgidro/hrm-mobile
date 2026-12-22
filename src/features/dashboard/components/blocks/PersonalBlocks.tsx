// The person's own day in small: meetings and tasks, three figures, shortcuts, news.
import React, { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import dayjs from 'dayjs';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { router, type Href } from 'expo-router';
import { useAuthStore } from '@/store/authStore';
import { useLargeText } from '@/store/textSizeStore';
import { dayMonth } from '@/i18n/dates';
import { Badge, Card, GroupedList, IconCircle, ListRow, QuickActions, SectionHeader, Skeleton, Text } from '@/ui';
import { encodeMediaUrl } from '@/features/media/mediaParam';
import { newsImageUrl, newsLang, newsListQuery, type CompanyNews } from '@/features/news/api/queries';
import { canAccessPage } from '@/utils/roles';
import { quickActions } from '../../board/homePersona';
import { faceQuery } from '../../faces/faceQueries';
import { agendaOf, todayItems, type TodayItem } from '../../utils/homeFacts';
import { homeQuizTopQuery } from '../../api/queries';
import { QuizTopCard } from '../shared/QuizTopCard';
import { BlockError, RowsSkeleton, useSilent, useTagPlace } from '../blockState';

const go = (href: string | Href) => () => router.push(href as Href);

/** `agendaShown` — the chairman's next meeting has a card of its own on this screen. */
export function TodayBlock({ agendaShown }: { agendaShown: boolean }) {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const zoom = useQuery({ ...faceQuery('zoom'), enabled: canAccessPage(user, 'zoom') });
  const chrono = useQuery({ ...faceQuery('chrono'), enabled: !!user?.employee?.id && canAccessPage(user, 'chrono') });
  const chairman = useQuery({ ...faceQuery('chairman'), enabled: canAccessPage(user, 'chairman') });
  const plan = chairman.data?.page === 'chairman' ? chairman.data.data : [];
  const items = todayItems(
    zoom.data?.page === 'zoom' ? zoom.data.data : [],
    chrono.data?.page === 'chrono' ? chrono.data.data : [],
    agendaShown ? agendaOf(plan).rest : plan,
  );
  const all = [zoom, chrono, chairman];
  const loading = all.some((q) => q.isLoading);
  const failed = all.filter((q) => q.isError);
  useSilent(!loading && failed.length === 0 && items.length === 0);
  const title = t('dashboard.blocks.today');
  const place = useTagPlace(true);
  if (loading) return <RowsSkeleton title={title} rows={2} />;
  // One source down: the others are still worth showing.
  if (items.length === 0) return failed.length > 0 ? <BlockError title={title} onRetry={() => failed.forEach((q) => void q.refetch())} /> : null;

  const say = (i: TodayItem) => {
    if (i.kind === 'task') return t('dashboard.facts.task');
    return [i.time, i.kind === 'meeting' ? 'Zoom' : t('modules.labels.chairman')].filter(Boolean).join(', ');
  };
  const tag = (i: TodayItem) => {
    if (i.kind === 'meeting') return i.live ? <Badge label={t('dashboard.faces.live')} tone="success" /> : undefined;
    if (i.kind !== 'task') return undefined;
    if (i.late > 0) return <Badge label={t('dashboard.facts.daysLate', { count: i.late })} tone="danger" />;
    if (i.left == null) return undefined;
    const soon = i.left <= 1;
    const label = i.left <= 0 ? t('dashboard.home.today') : i.left === 1 ? t('dashboard.facts.tomorrow') : t('dashboard.home.daysLeft', { count: i.left });
    return <Badge label={label} tone={soon ? 'warning' : 'neutral'} />;
  };
  return (
    <GroupedList
      title={title}
      testID="card-today"
      more={items.some((i) => i.kind === 'task') ? { label: t('common.all'), onPress: go('/topshiriqlar-xronologiyasi') } : undefined}
    >
      {items.map((i) => (
        <ListRow
          key={i.key}
          testID={`today-${i.key}`}
          title={i.title}
          titleLines={3}
          subtitle={say(i)}
          left={<IconCircle icon={i.kind === 'task' ? 'checklist' : i.kind === 'meeting' ? 'camera' : 'calendar'} />}
          {...place(tag(i))}
          onPress={go(i.href)}
        />
      ))}
    </GroupedList>
  );
}

export function QuickBlock() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const large = useLargeText();
  const items = quickActions(user).map((a) => ({ key: a.key, icon: a.icon, label: t(a.labelKey), onPress: go(a.route), testID: `quick-${a.key}` }));
  // Enlarged words do not fit a quarter of the width: two rows of two.
  const rows = large && items.length > 2 ? [items.slice(0, 2), items.slice(2)] : [items];
  return (
    <View testID="card-quick" style={styles.quick}>
      {rows.map((row) => (
        <QuickActions key={row[0]?.key ?? 'none'} items={row} />
      ))}
    </View>
  );
}

/** Drawn only where the server says the quiz runs. */
export function QuizBlock({ branchId }: { branchId: number | undefined }) {
  const q = useInfiniteQuery(homeQuizTopQuery(branchId));
  const pages = q.data?.pages;
  const on = pages?.[0]?.enabled === true;
  useSilent(!on);
  if (!on) return null;
  return (
    <QuizTopCard
      data={{ ...pages![0]!, items: pages!.flatMap((p) => p?.items ?? []) }}
      loading={false}
      more={{ has: !!q.hasNextPage, loading: q.isFetchingNextPage, next: () => void q.fetchNextPage() }}
    />
  );
}

const NEWS_SHOWN = 5;
export function NewsBlock() {
  const { t, i18n } = useTranslation();
  const q = useInfiniteQuery(newsListQuery(newsLang(i18n.language)));
  const items = (q.data?.pages[0]?.items ?? []).slice(0, NEWS_SHOWN);
  useSilent(q.isSuccess && items.length === 0);
  const title = t('dashboard.blocks.news');
  if (q.isPending) return <Skeleton height={190} radius={24} />;
  if (q.isError) return <BlockError title={title} onRetry={() => void q.refetch()} />;
  if (items.length === 0) return null;
  return (
    <View testID="card-news">
      <SectionHeader title={title} actionLabel={t('common.all')} onAction={go('/news')} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.shelfRoom} contentContainerStyle={styles.shelf}>
        {items.map((n) => (
          <NewsCard key={n.id} item={n} />
        ))}
      </ScrollView>
    </View>
  );
}

function NewsCard({ item }: { item: CompanyNews }) {
  const { t } = useTranslation();
  // Our small copy first, the site's own picture when it does not open.
  const [original, setOriginal] = useState(false);
  const uri = original ? item.image_source : newsImageUrl(item);
  const day = item.date ? dayjs(item.date) : null;
  return (
    <Card
      padded={false}
      testID={`home-news-${item.id}`}
      accessibilityLabel={item.title}
      onPress={go({ pathname: '/media', params: { kind: 'page', url: encodeMediaUrl(item.url), title: t('news.title') } } as Href)}
      style={styles.news}
    >
      {uri ? (
        <Image source={{ uri }} style={styles.cover} contentFit="cover" cachePolicy="memory-disk" onError={() => !original && item.image_source && setOriginal(true)} />
      ) : null}
      <View style={styles.newsText}>
        <Text variant="label" weight="600" numberOfLines={3}>
          {item.title}
        </Text>
        {day?.isValid() ? (
          <Text variant="caption" tone="muted">
            {day.isSame(dayjs(), 'day') ? t('dashboard.home.today') : dayMonth(day)}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  quick: { gap: 12 },
  // Room for the shadows of the cards: a scroll view cuts them at its own edge.
  shelfRoom: { marginHorizontal: -12, marginBottom: -20 },
  shelf: { gap: 12, paddingHorizontal: 12, paddingBottom: 24 },
  news: { width: 230, overflow: 'hidden' },
  cover: { width: '100%', height: 118 },
  newsText: { padding: 14, gap: 6 },
});
