// Shell of the tabs. Which ones are visible is `visibleTabs` (role + web v2 catalogue +
// nav.modules). Phones get the floating `TabBar`; on tablets the side `NavRail` is in the root
// layout, beside every screen, and there is no bar here. A swipe moves between neighbours in
// both (TabPager). Hidden tabs stay as routes: links and pushes to them keep working.
import { useEffect } from 'react';
import { router, useSegments, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { useBreakpoint } from '@/utils/responsive';
import { menuBadgesQuery } from '@/lib/menuBadges';
import { useNavSettings } from '@/lib/navSettings';
import { visibleTabs, ALL_TABS, type TabKey, tabRedirect, startRoute, startTab } from '@/utils/tabs';
import { canAccessPage } from '@/utils/roles';
import { TabBarCovers } from '@/ui/shellStore';
import { TabPager } from '@/features/shell/components/TabPager';
import { TabBar } from '@/features/shell/components/TabBar';
import { useHealthAutoOpen } from '@/features/health/hooks/useHealthAutoOpen';

export default function TabsLayout() {
  const { user } = useAuthStore();
  const { useRail } = useBreakpoint();
  const { data: badges } = useQuery(menuBadgesQuery());
  // Re-render the tab set once the master admin's module matrix arrives.
  useNavSettings();
  const visible = visibleTabs(user);
  const start = startTab(user, visible);
  const docBadge = (badges?.orders ?? 0) + (badges?.letters ?? 0) + (badges?.documents ?? 0);
  // Modullar tabidagi nishon — kutilayotgan so'rovlar; So'rovlar moduli (v2
  // requestPermission) yo'q rolga u hech qayerga olib bormaydi.
  const modulesBadge = canAccessPage(user, 'requests') ? (badges?.leaves ?? 0) : 0;

  // Rol keyinroq (auth/me) o'zgarsa — keshdagi foydalanuvchi bilan ochilgan tab
  // endi ruxsatsiz bo'lishi mumkin; devonxona esa `/` ni ochganda (Asosiy tabi
  // yo'q) — boshlang'ich tabga o'tamiz (devonxona: Hujjatlar · Buyruqlar, v2).
  const segments = useSegments() as string[];
  const active = segments[0] === '(tabs)' ? (segments[1] ?? 'index') : undefined;
  const redirectTo = tabRedirect(active, visible, start);
  const redirectRoute = redirectTo ? startRoute(user, visible) : null;
  useEffect(() => {
    if (redirectRoute) router.replace(redirectRoute as Href);
  }, [redirectRoute]);
  // Nurse: the health check opens over the start tab right after sign-in / app start.
  useHealthAutoOpen(!redirectTo && active != null && active === start);

  return (
    <TabBarCovers.Provider value={!useRail}>
      <TabPager
        // System back / edge-swipe walks BACK THROUGH VISITED TABS instead of
        // the default 'firstRoute' jump to Home.
        backBehavior="history"
        // Kiosk akkauntlarda — post / monitoring, devonxonada — Hujjatlar.
        initialRouteName={start}
        visible={visible}
        renderBar={({ active: open, spot, onPress }) =>
          useRail ? null : (
            <TabBar
              visible={visible}
              active={open}
              spot={spot}
              onPress={onPress as (key: TabKey) => void}
              badges={{ documents: docBadge, modules: modulesBadge }}
            />
          )
        }
      >
        {ALL_TABS.map((key) => (
          <TabPager.Screen key={key} name={key} />
        ))}
        {/* Eski tab yo'llari: buyruq/xat → Hujjatlar segmenti (redirect), mehmonlar —
            Modullar/Post orqali ochiladigan ekran. */}
        <TabPager.Screen name="orders" />
        <TabPager.Screen name="letters" />
        <TabPager.Screen name="mehmonlar" />
      </TabPager>
    </TabBarCovers.Provider>
  );
}
