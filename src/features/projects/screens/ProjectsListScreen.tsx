import { View, StyleSheet, TouchableOpacity, RefreshControl, FlatList } from 'react-native';
import { Text } from '@/ui/scaled';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { router } from 'expo-router';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { useBreakpoint } from '@/utils/responsive';
import { ScreenHeader, HeaderAction } from '@/components/ScreenHeader';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { LoadingView, EmptyState } from '@/components/StateViews';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { myWorkspacesQuery } from '../api/queries';

function Stat({ icon, value, styles, colors }: { icon: any; value: number; styles: any; colors: ThemeColors }) {
  return (
    <View style={styles.stat}>
      <Icon name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.statText}>{value}</Text>
    </View>
  );
}

export default function LoyihalarScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const bp = useBreakpoint();
  const cols = bp.isTablet ? (bp.isLandscape ? 3 : 2) : 1;

  const { data: items = [], isLoading, refetch, isFetching } = useQuery(myWorkspacesQuery());

  return (
    <Screen edges={['top']}>
      <ScreenHeader title={t('projects.title')} scope={<BranchSwitcher />} right={<HeaderAction icon="plus" accessibilityLabel={t('common.add')} onPress={() => router.push('/loyiha-form')} />} />
      {isLoading ? (
        <LoadingView />
      ) : (
        <FlatList
          data={items}
          key={cols}
          numColumns={cols}
          columnWrapperStyle={cols > 1 ? styles.gridRow : undefined}
          keyExtractor={(w) => String(w.id)}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={isFetching && !isLoading} onRefresh={refetch} tintColor={colors.primary} />}
          renderItem={({ item }) => {
            const members = item.members ?? [];
            return (
              <TouchableOpacity
                style={[styles.card, cols > 1 && styles.cardGrid]}
                activeOpacity={0.8}
                onPress={() => router.push({ pathname: '/loyiha-detail', params: { id: String(item.id) } })}
              >
                <View style={styles.cardTop}>
                  <View style={styles.iconWrap}><Icon name="board" size={22} color={colors.brandStrong} /></View>
                  <Text style={styles.name} numberOfLines={1} grow>{item.name || t('projects.nameFallback')}</Text>
                </View>
                {!!item.description && <Text style={styles.desc} numberOfLines={2}>{item.description}</Text>}
                <View style={styles.metaRow}>
                  <View style={styles.stats}>
                    <Stat icon="board" value={item.columns_count ?? 0} styles={styles} colors={colors} />
                    <Stat icon="checklist" value={item.cards_count ?? 0} styles={styles} colors={colors} />
                    <Stat icon="users" value={item.members_count ?? members.length} styles={styles} colors={colors} />
                  </View>
                  <View style={styles.avatars}>
                    {members.slice(0, 3).map((m, i) => (
                      <View key={m.id ?? i} style={{ marginLeft: i ? -8 : 0 }}>
                        <EmployeeAvatar emp={m.member ?? {}} size={26} />
                      </View>
                    ))}
                    {members.length > 3 && (
                      <View style={[styles.av, styles.avMore, { marginLeft: -8 }]}>
                        <Text style={styles.avMoreText}>+{members.length - 3}</Text>
                      </View>
                    )}
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <EmptyState icon="board" title={t('projects.empty')} />
          }
        />
      )}
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24 },

    card: { ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginBottom: 12 },
    gridRow: { gap: 12 },
    cardGrid: { flex: 1 },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' },
    name: { flex: 1, fontSize: 16, ...ff('800'), color: c.text },
    desc: { fontSize: 13, color: c.textSecondary, lineHeight: 19, marginTop: 10, ...ff('700') },

    metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 14 },
    stats: { flexDirection: 'row', gap: 14 },
    stat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    statText: { fontSize: 13, color: c.textSecondary, ...ff('700') },

    avatars: { flexDirection: 'row', alignItems: 'center' },
    av: { width: 26, height: 26, borderRadius: 13, backgroundColor: c.skeleton, borderWidth: 2, borderColor: c.card },
    avMore: { backgroundColor: c.cardBorder, alignItems: 'center', justifyContent: 'center' },
    avMoreText: { fontSize: 9, ...ff('800'), color: c.textSecondary },
  });
