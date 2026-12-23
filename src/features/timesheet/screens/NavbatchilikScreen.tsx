import { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Segmented } from '@/ui/Segmented';
import MyDutyScreen from './MyDutyScreen';
import MyDutyGridScreen from './MyDutyGridScreen';

type DutyTab = 'list' | 'grid';

// Single "Navbatchilik" entry (web parity — the web has one Navbatchilik page
// hosting both the list and the grid). Owns the Screen shell + header + the
// list/grid switcher; each child renders body-only via its `embedded` prop.
// The old separate /navbatchilik-grid route still resolves for deep links.
export default function NavbatchilikScreen() {
  const { t } = useTranslation();
  const [tab, setTab] = useState<DutyTab>('list');

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('timesheet.dutyTitle')}
        subtitle={tab === 'list' ? t('timesheet.dutySubtitle') : t('timesheet.dutyGridSubtitle')}
      />

      <View style={styles.tabsRow}>
        <Segmented<DutyTab>
          testID="duty-view"
          options={[
            { value: 'list', label: t('timesheet.dutyTabList') },
            { value: 'grid', label: t('timesheet.dutyTabGrid') },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>

      {/* Both mounted-on-demand; each owns its own month/group state. */}
      {tab === 'list' ? <MyDutyScreen embedded /> : <MyDutyGridScreen embedded />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tabsRow: { paddingHorizontal: 16, paddingTop: 12 },
});
