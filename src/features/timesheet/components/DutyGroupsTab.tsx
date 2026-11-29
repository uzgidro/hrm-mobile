// "Guruhlar" tab of the Navbatchilik screen (structure managers only): the list
// of every duty group with create / edit. The roster itself lives in the grid tab.
import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import { Badge, Button, ListRow } from '@/ui';
import type { NavbatchilikGroup } from '@/types';
import { allNavbatchilikGroupsQuery } from '../api/queries';
import { trimTime } from '../duty';

function shiftsSummary(g: NavbatchilikGroup): string {
  return (g.shifts ?? [])
    .map((s) => `${s.name ?? ''} ${trimTime(s.start)}–${trimTime(s.end)}`.trim())
    .join(' · ');
}

export default function DutyGroupsTab({ onEdit, onCreate }: {
  onEdit: (g: NavbatchilikGroup) => void;
  onCreate: () => void;
}) {
  const { t } = useTranslation();
  const q = useQuery(allNavbatchilikGroupsQuery());
  const [refreshing, setRefreshing] = useState(false);
  const groups = q.data ?? [];

  const refresh = async () => {
    setRefreshing(true);
    await q.refetch();
    setRefreshing(false);
  };

  if (q.isLoading) return <LoadingView />;
  if (q.isError) return <ErrorState title={t('dutyRoster.groupsLoadError')} onRetry={() => { void q.refetch(); }} />;

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
    >
      <Button label={t('dutyRoster.create')} icon="plus" onPress={onCreate} />
      {groups.length === 0 ? (
        <EmptyState icon="calendar" title={t('dutyRoster.groupsEmpty')} />
      ) : (
        <View style={styles.list}>
          {groups.map((g) => (
            <ListRow
              key={g.id}
              title={g.name ?? `#${g.id}`}
              subtitle={shiftsSummary(g)}
              right={<Badge label={g.is_active === false ? t('dutyRoster.inactive') : t('dutyRoster.active')} tone={g.is_active === false ? 'neutral' : 'success'} />}
              below={g.effective_member_count != null ? <Badge label={t('dutyRoster.membersCount', { count: g.effective_member_count })} /> : undefined}
              chevron
              pressable
              onPress={() => onEdit(g)}
            />
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 32, gap: 12 },
  list: { gap: 8 },
});
