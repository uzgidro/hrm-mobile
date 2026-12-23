// Bosh sahifa headeri (v2 top bar'ning telefon shakli): salomlashuv + sana/bo'lim,
// o'ngda qidiruv (modullar — v2 katalogidan), bildirishnomalar, mavzu.
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import dayjs from 'dayjs';
import { router, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { useAuthStore } from '@/store/authStore';
import { useLargeText, useTextScale } from '@/store/textSizeStore';
import { menuBadgesQuery } from '@/lib/menuBadges';
import { useNavSettings } from '@/lib/navSettings';
import { monthName, weekdayName } from '@/i18n/dates';
import { visibleCatalog } from '@/utils/moduleCatalog';
import { moduleTint } from '@/theme/tokens';
import { Icon } from '@/components/Icon';
import { BranchSwitcher } from '@/components/BranchSwitcher';
import { IconButton, ListRow, SearchField, Sheet, Text } from '@/ui';
import { userDisplayName } from '@/utils/roles';
import type { User } from '@/types';
import { givenName } from '../utils/shiftProgress';
import { foldText } from '@/utils/searchFold';
import { useWinter } from '@/lib/useWinter';
import { SnowFolk } from '@/ui/winter/SnowFolk';
import { NewYearCard } from './NewYearCard';

/** Size of the `title` variant, and the average width of a bold letter as a share of it. */
const TITLE_SIZE = 22;
const LETTER_EM = 0.56;

export function greetingKey(hour: number): string {
  if (hour < 12) return 'dashboard.home.greetingMorning';
  if (hour < 18) return 'dashboard.home.greetingDay';
  return 'dashboard.home.greetingEvening';
}

/**
 * Whom the greeting addresses. A person's card (employee, or the admin account's own
 * `legal_name`) → the given name; any other account → `userDisplayName` as is (kiosk
 * name, login, e-mail — v2 getDisplayName). Master/admin used to read «Foydalanuvchi».
 */
export function greetingName(user?: User | null): string {
  const personal = (user?.employee?.legal_name ?? user?.admin?.legal_name ?? '').trim();
  if (personal) return givenName(personal);
  return userDisplayName(user) ?? '';
}

export function HomeHeader() {
  const { t } = useTranslation();
  const { colors: c, isDark, setMode } = useTheme();
  const user = useAuthStore((s) => s.user);
  const { data: badges } = useQuery(menuBadgesQuery());
  // Modul sozlamalari (nav.modules) kelganda qidiruv natijalari yangilansin.
  const navOverrides = useNavSettings();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(0);
  const large = useLargeText();
  const textScale = useTextScale();
  const winter = useWinter();

  const now = dayjs();
  const name = greetingName(user) || t('dashboard.userFallback');
  const dateLine = `${weekdayName(now.day())}, ${now.date()} ${monthName(now.month(), { genitive: true })}`;

  const results = useMemo(() => {
    const q = foldText(query.trim());
    const all = visibleCatalog(user).filter((m) => m.page !== 'home');
    return q ? all.filter((m) => foldText(t(m.labelKey)).includes(q)) : all.slice(0, 8);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, user, t, navOverrides]);

  // One line whenever the name allows it: the greeting gets smaller before it breaks.
  const greeting = t(greetingKey(now.hour()), { name });
  const fontSize = Math.max(17, Math.min(TITLE_SIZE, Math.floor(width / ([...greeting].length * LETTER_EM) / textScale)));
  const title = (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <Text
        variant="title"
        numberOfLines={1}
        grow
        testID="home-greeting"
        accessibilityRole="header"
        style={width > 0 && { fontSize, lineHeight: Math.ceil(fontSize * 1.27) }}
      >
        {greeting}
      </Text>
    </View>
  );

  return (
    <View style={[styles.header, winter && styles.onCards]}>
      {/* Large text: the greeting takes the whole width, the buttons stand beside the date. */}
      {large && title}
      <View style={styles.row}>
        <View style={styles.text}>
          {!large && title}
          <Text variant="caption" tone="subtle" numberOfLines={1} grow>
            {dateLine}
          </Text>
          {/* Global / ko'p filialli hisob — faol filialni tanlash (boshqalarda chizilmaydi). */}
          <BranchSwitcher />
        </View>
        <IconButton icon="search" accessibilityLabel={t('dashboard.home.searchTitle')} onPress={() => setSearchOpen(true)} />
        <IconButton
          icon="bell"
          accessibilityLabel={t('modules.labels.notifications')}
          badge={badges?.unread_notifications}
          onPress={() => router.push('/notifications' as Href)}
        />
        <IconButton
          icon={isDark ? 'sun' : 'moon'}
          accessibilityLabel={t('dashboard.home.toggleTheme')}
          onPress={() => setMode(isDark ? 'light' : 'dark')}
        />
      </View>

      {winter && <SnowFolk />}
      <NewYearCard />

      <Sheet scroll visible={searchOpen} onClose={() => setSearchOpen(false)} title={t('dashboard.home.searchTitle')}>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('dashboard.home.searchPlaceholder')} autoFocus />
        <View style={styles.results}>
          {results.map((m) => {
            const tint = moduleTint(c, m.tint);
            return (
              <ListRow
                key={m.page}
                title={t(m.labelKey)}
                left={
                  <View style={[styles.icon, { backgroundColor: tint.wash }]}>
                    <Icon name={m.icon} size={18} color={tint.fg} />
                  </View>
                }
                chevron
                onPress={() => {
                  setSearchOpen(false);
                  router.push(m.route as Href);
                }}
              />
            );
          })}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 8, paddingBottom: 12 },
  /** The bank of snow lies on the first cards, so no gap and above them. */
  onCards: { paddingBottom: 0, zIndex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  text: { flex: 1, minWidth: 0, marginRight: 4 },
  results: { marginTop: 8 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
