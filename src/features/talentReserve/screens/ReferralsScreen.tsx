// A department head's inbox: candidates HR referred to their departments (web v2 talent reserve,
// «referred» tab).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { PagedList } from '@/components/PagedList';
import { Avatar, Badge, Chip, ListRow, PageHeader, Screen } from '@/ui';
import { myReferralsQuery, talentAccessQuery } from '../api';
import { REFERRAL_STATUSES, REFERRAL_TONE, type ReferralRow, type ReferralStatus } from '../utils/referrals';
import { ChipScroll } from '@/components/ChipScroll';

export default function ReferralsScreen() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ReferralStatus | ''>('pending');
  const query = useInfiniteQuery(myReferralsQuery(status));
  const pending = useQuery(talentAccessQuery()).data?.pending_referrals ?? 0;

  const row = (r: ReferralRow) => (
    <ListRow
      testID={`referral-${r.id}`}
      pressable
      left={<Avatar name={r.full_name} uri={r.photo_url} size={44} />}
      title={r.full_name}
      subtitle={[r.viewed_at ? '' : t('talent.unviewedHint'), r.desired_position, r.department_name, dayjs(r.created_at).format('DD.MM.YYYY')].filter(Boolean).join(' · ')}
      titleLines={2}
      right={<Badge label={t(`talent.status.${r.status}`)} tone={REFERRAL_TONE[r.status]} />}
      onPress={() => router.push({ pathname: '/nomzod', params: { id: r.user_id } })}
    />
  );

  return (
    <Screen scroll={false} edges={['top', 'bottom']}>
      <PageHeader title={t('talent.title')} />
      <View style={styles.chips}>
        <ChipScroll bleed>
          {REFERRAL_STATUSES.map((s) => (
            <Chip
              key={s}
              testID={`referral-filter-${s}`}
              label={t(`talent.status.${s}`)}
              count={s === 'pending' && pending > 0 ? pending : undefined}
              selected={status === s}
              onPress={() => setStatus(s)}
            />
          ))}
          <Chip testID="referral-filter-all" label={t('talent.all')} selected={status === ''} onPress={() => setStatus('')} />
        </ChipScroll>
      </View>
      <PagedList
        query={query}
        renderItem={row}
        keyExtractor={(r) => String(r.id)}
        emptyTitle={t('talent.empty')}
        emptyMessage={t('talent.emptyHint')}
        ItemSeparatorComponent={Gap}
      />
    </Screen>
  );
}

function Gap() {
  return <View style={styles.gap} />;
}

const styles = StyleSheet.create({
  chips: { paddingBottom: 8 },
  gap: { height: 8 },
});
