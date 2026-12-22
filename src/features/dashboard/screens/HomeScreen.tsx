// v3 bosh sahifa («Tomchi × v2», spec §7). Qaysi panel — `homeBoardFor` (web v2
// DashboardPage porti): xodim / apparat → HomeBlocks, kiosk akkauntlar → o'z tabiga
// (post / monitoring). Pull-to-refresh barcha panel so'rovlarini yangilaydi.
// Blocks and their order are the person's own (2026-11-24, `useHomeBoard`).
import React, { useCallback, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { Redirect, router, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store/authStore';
import { homeBoardFor } from '@/utils/homeBoard';
import { MENU_BADGES_KEY } from '@/lib/menuBadges';
import { groundTop } from '@/theme/accents';
import { useTheme } from '@/theme/ThemeProvider';
import { LoadingView, Screen } from '@/ui';
import { dashboardKeys } from '../api/queries';
import { HomeHeader } from '../components/HomeHeader';
import { HomeBlocks } from '../components/HomeBlocks';
import { homeKeys, useHomeBoard } from '../board/useHomeBoard';

/** Roots of everything a block may show; only what is mounted is fetched again. */
const HOME_ROOTS: readonly (readonly string[])[] = [
  dashboardKeys.all, ['attendance'], ['birthdays'], ['work-leaves'], ['mobile-checkins'], ['order-acts'], ['my-team'],
  ['kpi'], ['ijro'], ['news'], ['quiz-top-pages'], ['registrations'], ['health-checks'], ['sanatorium'], ['medicalExam'], ['hik-monitoring'],
];

export default function HomeScreen() {
  const user = useAuthStore((s) => s.user);
  const { colors: c } = useTheme();
  const queryClient = useQueryClient();
  const board = homeBoardFor(user);
  const kind = board === 'employee' || board === 'leader' ? board : null;
  const home = useHomeBoard(kind);
  const [refreshing, setRefreshing] = useState(false);

  // Blocks a screen and a half down from the top of the window are fetched; the rest wait.
  const { height } = useWindowDimensions();
  const [scrolled, setScrolled] = useState(0);
  const onScroll = useCallback((y: number) => setScrolled((max) => (y > max + 80 ? y : max)), []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await Promise.all(
        [...HOME_ROOTS, MENU_BADGES_KEY, homeKeys.all].map((queryKey) => queryClient.invalidateQueries({ queryKey: [...queryKey] }),
        ),
      );
    } finally {
      setRefreshing(false);
    }
  }, [queryClient]);

  // Bosh sahifasi boshqa joyda bo'lgan rollar (v2 DashboardPage bilan bir xil yo'naltirish).
  const elsewhere: Partial<Record<typeof board, string>> = {
    post: '/post',
    monitoring: '/monitoring',
    chancellery: '/documents?seg=orders',
    // v2 /filiallar — Asosiy tab admin uchun Filiallar ekranini o'zi ko'rsatadi (app/(tabs)/index.tsx);
    // bu yerga faqat Filiallar moduli o'chirilganda keladi.
    admin: '/modules',
    guest: '/registratsiya-holati', // v2 RegistrationStatusPage
  };
  const target = elsewhere[board];
  if (target) return <Redirect href={target as Href} />;

  return (
    <Screen refreshing={refreshing} onRefresh={onRefresh} onScroll={onScroll} groundTop={groundTop(home.config.look?.bg, c)} testID="home-screen">
      <HomeHeader />
      {!kind || !home.localRead ? null : home.ready ? (
        <HomeBlocks
          board={kind}
          blocks={home.visible}
          look={home.config.look}
          items={home.config.items}
          reach={scrolled + height * 1.5}
          onCustomise={() => router.push('/home-customise' as Href)}
        />
      ) : (
        <LoadingView />
      )}
    </Screen>
  );
}
