// «Eng zukko xodimlar» — everyone who took the daily quiz (quiz.uge.uz) on its latest day:
// today once results come in, else the last day that had any. Web v2 counterpart: QuizFace.
// The rows scroll inside the card and the next page loads near their end, as on the web.
// Rows carry the linked HR card's name, photo and position when the server matched one.
import React from 'react';
import { ActivityIndicator, ScrollView, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { Avatar, Badge, Card, ListRow, Skeleton, Text } from '@/ui';
import type { QuizTop } from '../../api/queries';

/** 92 → «1:32». */
export function mmss(sec: number | null | undefined): string | null {
  if (sec == null) return null;
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The next page of the list: whether there is one, whether it is loading, and how to ask for it. */
export type QuizMore = { has: boolean; loading: boolean; next: () => void };

/** The list's own height: about eight rows, then it scrolls inside the card. */
const LIST_MAX_HEIGHT = 440;
/** Ask for the next page this close to the list's end. */
const LOAD_AHEAD = 160;

export function QuizTopCard({ data, loading, more }: { data: QuizTop | undefined; loading: boolean; more?: QuizMore }) {
  const { t } = useTranslation();
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    if (more?.has && !more.loading && contentOffset.y + layoutMeasurement.height >= contentSize.height - LOAD_AHEAD) more.next();
  };
  const day = data?.date ? dayjs(data.date) : null;
  const items = data?.items ?? [];

  let body: React.ReactNode;
  if (loading || !data) body = <Skeleton height={120} />;
  else if (data.configured === false) body = <Text variant="caption" tone="subtle">{t('dashboard.home.quizNotConfigured')}</Text>;
  else if (data.available === false) body = <Text variant="caption" tone="subtle">{t('dashboard.home.quizUnavailable')}</Text>;
  else if (items.length === 0) body = <Text variant="caption" tone="subtle">{t('dashboard.home.quizEmpty')}</Text>;
  else
    body = (
      <>
        <Text variant="caption" tone="subtle" testID="quiz-summary">
          {[
            day ? (day.isSame(dayjs(), 'day') ? t('dashboard.home.quizToday') : day.format('DD.MM.YYYY')) : null,
            `${t('dashboard.home.quizParticipants')}: ${data.participants ?? 0}`,
            data.avg_percent != null ? `${t('dashboard.home.quizAverage')}: ${Math.round(data.avg_percent)}%` : null,
            data.stale ? t('dashboard.home.quizStale') : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
        <ScrollView style={{ maxHeight: LIST_MAX_HEIGHT }} nestedScrollEnabled onScroll={onScroll} scrollEventThrottle={100} testID="quiz-list">
          {items.map((r) => {
          const name = r.legal_name || r.full_name;
          const sub = r.job_position_name || r.hr_department || r.department || undefined;
          const time = mmss(r.duration_s);
          const score = r.score != null && r.max_score != null ? `${r.score}/${r.max_score}` : null;
          return (
            <ListRow
              key={`${r.rank}-${r.full_name}`}
              title={`${r.rank}. ${name}`}
              subtitle={[sub, score, time].filter(Boolean).join(' · ') || undefined}
              left={<Avatar name={name} uri={r.photo_path ?? undefined} thumb={r.photo_thumb_path ?? undefined} size={36} />}
              right={
                <View>
                  <Badge label={`${Math.round(r.percent)}%`} tone={r.rank <= 3 ? 'brand' : 'success'} />
                </View>
              }
            />
          );
          })}
          {more?.loading ? <ActivityIndicator style={{ paddingVertical: 8 }} testID="quiz-more-loading" /> : null}
        </ScrollView>
      </>
    );

  return (
    <Card title={t('dashboard.home.quizTop')} icon="graduation" tint="amber" testID="card-quiz-top">
      {body}
    </Card>
  );
}
