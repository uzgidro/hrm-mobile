// «Tug'ilgan kunlar» — xodim va rahbar panellarida bir xil. O'z so'rovi, o'z xatosi.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Avatar, Badge, Card, IconCircle, ListRow, Skeleton, Text } from '@/ui';
import { homeBirthdaysQuery } from '../../api/queries';
import { BlockError, useTagPlace } from '../blockState';

/** `small` — half of a row: only the nearest person. */
export function BirthdaysCard({ branchId, limit = 5, small = false }: { branchId: number | undefined; limit?: number; small?: boolean }) {
  const { t } = useTranslation();
  const q = useQuery(homeBirthdaysQuery(branchId));
  const rows = (q.data ?? []).slice().sort((a, b) => a.days_left - b.days_left).slice(0, limit);
  const place = useTagPlace(true);
  const first = rows[0];
  if (q.isError) return <BlockError title={t('dashboard.home.birthdays')} onRetry={() => void q.refetch()} small={small} />;
  if (small) {
    if (q.isPending) return <Skeleton height={158} radius={30} />;
    return (
      <Card
        padded={false}
        testID="card-birthdays"
        accessibilityLabel={[t('dashboard.home.birthdays'), first?.legal_name].filter(Boolean).join(': ')}
        onPress={() => router.push('/birthdays' as Href)}
        style={styles.small}
      >
        <View style={styles.top}>
          {first ? <Avatar name={first.legal_name} uri={first.photo_path} thumb={first.photo_thumb_path} size={44} /> : null}
          <IconCircle icon="cake" tone="soft" size={40} />
        </View>
        <View>
          <Text variant="label" weight="600" numberOfLines={2}>
            {first ? shortName(first.legal_name) : t('dashboard.home.noBirthdays')}
          </Text>
          {first ? (
            <Text variant="caption" tone="muted">
              {first.days_left === 0 ? t('dashboard.facts.birthdayToday') : t('dashboard.facts.birthdayIn', { count: first.days_left })}
            </Text>
          ) : null}
        </View>
      </Card>
    );
  }
  return (
    <Card
      title={t('dashboard.home.birthdays')}
      icon="gift"
      tint="pink"
      testID="card-birthdays"
      action={{ label: t('common.all'), onPress: () => router.push('/birthdays' as Href) }}
    >
      {q.isPending ? (
        <Skeleton height={120} />
      ) : rows.length === 0 ? (
        <Text variant="caption" tone="subtle">
          {t('dashboard.home.noBirthdays')}
        </Text>
      ) : (
        rows.map((b) => (
          <ListRow
            key={b.id}
            title={b.legal_name}
            subtitle={b.job_position?.name}
            left={<Avatar name={b.legal_name} uri={b.photo_path} thumb={b.photo_thumb_path} size={36} />}
            {...place(
              <Badge
                label={b.days_left === 0 ? t('dashboard.home.birthdayToday') : t('dashboard.home.daysLeft', { count: b.days_left })}
                tone={b.days_left === 0 ? 'brand' : 'neutral'}
              />,
            )}
          />
        ))
      )}
    </Card>
  );
}

/** «Karimova Nodira Anvarovna» → «Karimova Nodira»: half a row has no room for the third name. */
const shortName = (name: string) => name.trim().split(/\s+/).slice(0, 2).join(' ');

const styles = StyleSheet.create({
  small: { flex: 1, minHeight: 158, paddingVertical: 14, paddingHorizontal: 16, justifyContent: 'space-between', gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
