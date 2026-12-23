import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { useNeedsBranchPicker } from '@/lib/useActiveBranch';
import { useAuthStore } from '@/store/authStore';
import { pill } from '@/theme/tokens';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Screen } from '@/components/Screen';
import { SplitLayout } from '@/components/SplitLayout';
import { SelectItemPlaceholder } from '@/components/SelectItemPlaceholder';
import { IconButton, Segmented } from '@/ui';
import { ListFilterBar } from '@/components/ListFilterBar';
import { PagedList, usePagedRows } from '@/components/PagedList';
import { useDebouncedValue } from '@/lib/useDebouncedValue';
import { menuBadgesQuery } from '@/lib/menuBadges';
import { useBreakpoint } from '@/utils/responsive';
import { selectSplitId } from '@/utils/splitView';
import { needsMyAction, isOrderUnseen, orderStatusOptions } from '@/utils/orderStatus';
import { ordersListQuery, allOrderCategoriesQuery, type OrdersTab } from '../api/queries';
import { OrderListCard } from '../components/OrderListCard';
import { OrderDetailView } from '../components/OrderDetailView';

const TAB_KEYS: { key: OrdersTab; labelKey: string }[] = [
  { key: 'action', labelKey: 'orders.tabAction' },
  { key: 'mine', labelKey: 'orders.tabMine' },
  { key: 'all', labelKey: 'common.all' },
];

export default function OrdersListScreen({ embedded = false }: { embedded?: boolean } = {}) {
  const { user } = useAuthStore();
  const employee = user?.employee;
  const employeeId = employee?.id;
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  // Landing tab: "Menda" only when the menu badge says something waits for
  // me, otherwise "Barchasi" (web default) — see LettersListScreen.
  const [tabChoice, setTabChoice] = useState<OrdersTab | null>(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search);
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const bp = useBreakpoint();
  const split = bp.isTablet && bp.isLandscape;
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Same server number the tab bar shows.
  const { data: badges } = useQuery(menuBadgesQuery());
  const actionCount = badges?.orders ?? 0;
  const tab: OrdersTab = tabChoice ?? (actionCount > 0 ? 'action' : 'all');
  const setTab = setTabChoice;
  const hasBranches = useNeedsBranchPicker();

  // Server-paged; tab/chips/search are server params (see `ordersListServerParams`).
  const query = useInfiniteQuery(
    ordersListQuery({ tab, categoryId: categoryFilter, status: statusFilter, search: debouncedSearch, employeeId }),
  );
  const { rows: orders } = usePagedRows(query);

  const { data: categories = [] } = useQuery(allOrderCategoriesQuery());
  const categoryOptions = useMemo(
    () => [...categories].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'uz')),
    [categories],
  );
  const statusOptions = useMemo(() => orderStatusOptions(), []);

  // Auto-select the first row when entering split with nothing selected yet
  // (so the detail pane isn't blank on first tablet-landscape render); clear
  // the selection when leaving split (rotate back to portrait / phone) so
  // re-entering split starts fresh instead of resuming a stale id. Also
  // re-anchors to the first visible row whenever the currently selected id
  // falls out of the list (tab switch, or the order left the list after an
  // action) — otherwise the detail pane would keep showing a stale order that
  // no longer matches the current filter/tab.
  useEffect(() => {
    setSelectedId((current) => selectSplitId(orders, current, split));
  }, [split, orders]);

  // The create control of the pane. Embedded in the Hujjatlar
  // tab it sits at the end of the scope row instead of on a row of its own (QA).
  const createBtn = <IconButton icon="plus" testID="orders-create" accessibilityLabel={t('orders.createTitle')} onPress={() => router.push('/create-order')} />;

  const listPane = (
    <>
      {/* v3: Hujjatlar tabi segmenti ichida sarlavhani tab o'zi chizadi. */}
      {!embedded && (
        <View style={styles.header}>
          <Text style={styles.title}>{t('orders.title')}</Text>
          {createBtn}
        </View>
      )}

      {/* Scope = shared Segmented . */}
      <View style={[styles.tabsRow, embedded && styles.tabsRowEmbedded]}>
        <View style={styles.flex1}>
          <Segmented
            options={TAB_KEYS.map((tabItem) => ({
              value: tabItem.key,
              label: t(tabItem.labelKey),
              count: tabItem.key === 'action' ? actionCount : undefined,
            }))}
            value={tab}
            onChange={setTab}
            testID="orders-scope"
          />
        </View>
        {embedded && createBtn}
      </View>

      {/* Only this tab follows the branch: what waits for me and what is mine comes from every branch. */}
      {tab === 'all' && hasBranches && (
        <View style={styles.branchRow}>
          <BranchSwitcher />
        </View>
      )}

      {/* Tur va holat — bitta «Filtr» tugmasi ortida (ilgari 2 ta aylanadigan chip qatori edi). */}
      <ListFilterBar
        testID="orders-filters"
        search={search}
        onSearch={setSearch}
        placeholder={t('orders.searchPlaceholder')}
        groups={[
          ...(categoryOptions.length
            ? [{
                key: 'category',
                title: t('orders.filterCategoryTitle'),
                allValue: 'all',
                allLabel: t('orders.filterAllCategories'),
                options: categoryOptions.map((c) => ({ value: String(c.id), label: c.name })),
                value: categoryFilter === 'all' ? 'all' : String(categoryFilter),
                onChange: (v: string) => setCategoryFilter(v === 'all' ? 'all' : Number(v)),
              }]
            : []),
          {
            key: 'status',
            title: t('orders.filterStatusTitle'),
            allValue: 'all',
            allLabel: t('orders.filterAllStatuses'),
            options: statusOptions,
            value: statusFilter,
            onChange: setStatusFilter,
          },
        ]}
      />

      <PagedList
        query={query}
        filtersActive={!!search.trim() || categoryFilter !== 'all' || statusFilter !== 'all'}
        onClearFilters={() => { setSearch(''); setCategoryFilter('all'); setStatusFilter('all'); }}
        keyExtractor={(o) => String(o.id)}
        emptyIcon="doc"
        emptyTitle={tab === 'action' ? t('orders.emptyAction') : t('orders.emptyAll')}
        renderItem={(o) => (
          <OrderListCard
            order={o}
            action={needsMyAction(o, employeeId)}
            unseen={isOrderUnseen(o, employeeId)}
            onPress={split ? () => setSelectedId(o.id) : undefined}
            selected={split && o.id === selectedId}
          />
        )}
      />
    </>
  );

  if (split) {
    return (
      <Screen edges={embedded ? [] : ['top']} maxWidth="full">
        <SplitLayout
          master={listPane}
          detail={selectedId != null ? <OrderDetailView key={selectedId} id={selectedId} embedded /> : null}
          placeholder={<SelectItemPlaceholder icon="doc" />}
        />
      </Screen>
    );
  }

  return <Screen edges={embedded ? [] : ['top']}>{listPane}</Screen>;
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
    title: { flex: 1, fontSize: 34, ...ff('900'), color: c.text },
    flex1: { flex: 1 },

    tabsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
    branchRow: { paddingHorizontal: 20, paddingBottom: 10 },
    tabsRowEmbedded: { paddingTop: 12 },



    searchWrap: { paddingHorizontal: 16, paddingBottom: 10 },
    chipRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10, alignItems: 'center' },
    chip: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    // Selected filter chip = soft tint, not a violet fill (the "+" is the only primary).
    chipActive: { backgroundColor: c.brand, borderColor: c.brand },
    chipText: { fontSize: 15, ...ff('800'), color: c.text },
    chipTextActive: { color: c.fgOnBrand },
    chipSubtle: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', ...pill(c) },
    chipSubtleActive: { backgroundColor: c.brand, borderColor: c.brand },
    chipSubtleText: { fontSize: 15, ...ff('800'), color: c.text },
    chipSubtleTextActive: { color: c.fgOnBrand },
  });
