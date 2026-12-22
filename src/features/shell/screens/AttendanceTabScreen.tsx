// Frame of the «Attendance» tab: title and two segments. The first one opens unless the address
// asks for another (`?seg=team`). Which segments there are, and the screens in them, belong to
// the route file (`app/(tabs)/attendance.tsx`).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Segmented, Text } from '@/ui';

export type AttendanceSegment = 'live' | 'mine' | 'team';

export default function AttendanceTabScreen({
  segments,
  renderSegment,
}: {
  segments: { value: AttendanceSegment; label: string }[];
  renderSegment: (seg: AttendanceSegment) => React.ReactNode;
}) {
  const { t } = useTranslation();
  const { seg: requested } = useLocalSearchParams<{ seg?: string }>();
  const [chosen, setChosen] = useState<AttendanceSegment | null>(null);
  const seg = chosen ?? segments.find((s) => s.value === requested)?.value ?? segments[0]!.value;

  const onChange = (next: AttendanceSegment) => {
    setChosen(next);
    router.setParams({ seg: next });
  };

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <View style={styles.header}>
        <Text variant="display" accessibilityRole="header" style={styles.title}>
          {t('tabs.attendance')}
        </Text>
        <Segmented testID="attendance-segments" options={segments} value={seg} onChange={onChange} />
      </View>
      <View style={styles.body}>{renderSegment(seg)}</View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4, gap: 10 },
  title: { paddingHorizontal: 4 },
  body: { flex: 1 },
});
