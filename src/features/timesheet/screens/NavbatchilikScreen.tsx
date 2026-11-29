import { useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import MyDutyScreen from './MyDutyScreen';
import MyDutyGridScreen from './MyDutyGridScreen';
import DutyGroupsTab from '../components/DutyGroupsTab';
import { DutyGroupFormSheet } from '../components/DutyGroupFormSheet';
import { useAuthStore } from '@/store/authStore';
import { canManageStructure } from '@/utils/roles';
import type { NavbatchilikGroup } from '@/types';

type DutyTab = 'list' | 'grid' | 'groups';

// Single "Navbatchilik" entry (web parity — the web has one Navbatchilik page
// hosting both the list and the grid). Owns the Screen shell + header + the
// list/grid switcher; each child renders body-only via its `embedded` prop.
// The old separate /navbatchilik-grid route still resolves for deep links.
export default function NavbatchilikScreen() {
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  const [tab, setTab] = useState<DutyTab>('list');
  // Group create/edit is the structure managers' (HR / admin / master) gate.
  const canManage = canManageStructure(useAuthStore((st) => st.user));
  const [editing, setEditing] = useState<{ group: NavbatchilikGroup | null } | null>(null);

  return (
    <Screen edges={['top', 'bottom']}>
      <ScreenHeader
        title={t('timesheet.dutyTitle')}
        subtitle={tab === 'list' ? t('timesheet.dutySubtitle') : tab === 'grid' ? t('timesheet.dutyGridSubtitle') : t('dutyRoster.tabGroups')}
      />

      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'list' && styles.tabActive]}
          onPress={() => setTab('list')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, tab === 'list' && styles.tabTextActive]}>
            {t('timesheet.dutyTabList')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'grid' && styles.tabActive]}
          onPress={() => setTab('grid')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, tab === 'grid' && styles.tabTextActive]}>
            {t('timesheet.dutyTabGrid')}
          </Text>
        </TouchableOpacity>
        {canManage && (
          <TouchableOpacity
            style={[styles.tab, tab === 'groups' && styles.tabActive]}
            onPress={() => setTab('groups')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabText, tab === 'groups' && styles.tabTextActive]}>
              {t('dutyRoster.tabGroups')}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Both mounted-on-demand; each owns its own month/group state. */}
      {tab === 'list' ? <MyDutyScreen embedded /> : tab === 'grid' ? <MyDutyGridScreen embedded /> : (
        <DutyGroupsTab onCreate={() => setEditing({ group: null })} onEdit={(g) => setEditing({ group: g })} />
      )}
      {editing && (
        <DutyGroupFormSheet
          group={editing.group}
          onClose={() => setEditing(null)}
          onSaved={() => setEditing(null)}
        />
      )}
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    tabsRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
    tab: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: c.card, borderWidth: 2, borderColor: c.cardBorder, alignItems: 'center' },
    tabActive: { backgroundColor: c.primarySoft, borderColor: c.primaryLight },
    tabText: { fontSize: 13, ...ff('700'), color: c.textSecondary },
    tabTextActive: { color: c.primary },
  });
