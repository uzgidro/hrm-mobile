// Menu tab: the web v2 catalogue (visibleCatalog → canAccessPage + nav.modules) by its sections,
// each a glass card of round icons; last the pages only the phone has (birthdays,
// notifications, assistant, QR sign-in). Salary is not here: v2 has no such page.
import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { useAuthStore } from '@/store/authStore';
import { useNavSettings } from '@/lib/navSettings';
import { menuBadgesQuery, type MenuBadges } from '@/lib/menuBadges';
import { Icon, type IconName } from '@/components/Icon';
import { canAccessPage, type PageKey } from '@/utils/roles';
import { catalogBySection, visibleCatalog } from '@/utils/moduleCatalog';
import { useBreakpoint } from '@/utils/responsive';
import { useLargeText, useTextScale } from '@/store/textSizeStore';
import { fitLabelFontSize, longestWord } from '@/utils/fitLabel';
import { Card, CountBadge, EmptyState, Screen, SearchField, Text } from '@/ui';

type Tile = { key: string; label: string; icon: IconName; route: string; badge?: number };
type Group = { title: string; tiles: Tile[] };

const GAP = 4;
const CARD_PAD = 10;

function badgeFor(page: string, b: MenuBadges | undefined): number | undefined {
  if (!b) return undefined;
  switch (page) {
    case 'orders':
      return b.orders;
    case 'letters':
      return b.letters;
    case 'documents':
      return b.documents;
    case 'projects':
      return b.projects;
    case 'support':
      return b.support;
    case 'vehicles':
      return b.fleet;
    case 'requests':
      return b.leaves;
    case 'medicalRequests':
      return b.medical_requests;
    case 'notifications':
      return b.unread_notifications;
    default:
      return undefined;
  }
}

/** Qidiruv uchun: kichik harf, apostrof variantlari birlashtiriladi. */
function norm(s: string): string {
  return s.toLowerCase().replace(/[‘’ʻʼ`]/g, "'").trim();
}

export default function ModulesScreen() {
  const { t } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const navOverrides = useNavSettings();
  const { sizeClass } = useBreakpoint();
  const { data: badges } = useQuery(menuBadgesQuery());
  const [query, setQuery] = useState('');
  const [width, setWidth] = useState(0);

  const groups = useMemo<Group[]>(() => {
    const catalog = catalogBySection(visibleCatalog(user).filter((m) => m.page !== 'home')).map((g) => ({
      title: t(`modules.sections.${g.section}`),
      tiles: g.items.map((m) => ({
        key: m.page,
        label: t(m.labelKey),
        icon: m.icon,
        route: m.route,
        badge: badgeFor(m.page, badges),
      })),
    }));
    // Mobil-faqat sahifalar (v2 menyusida yo'q).
    const extras: (Tile & { page: PageKey })[] = [
      { page: 'birthdays', key: 'birthdays', label: t('modules.labels.birthdays'), icon: 'gift', route: '/birthdays' },
      { page: 'notifications', key: 'notifications', label: t('modules.labels.notifications'), icon: 'bell', route: '/notifications', badge: badgeFor('notifications', badges) },
      { page: 'assistant', key: 'assistant', label: t('modules.labels.assistant'), icon: 'target', route: '/assistant' },
      ...(Platform.OS !== 'web'
        ? [{ page: 'profile' as PageKey, key: 'qrLogin', label: t('qrLogin.menu'), icon: 'qr' as IconName, route: '/qr-scan' }]
        : []),
    ];
    const other = extras.filter((x) => canAccessPage(user, x.page));
    return other.length ? [...catalog, { title: t('modules.sections.other'), tiles: other }] : catalog;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, navOverrides, badges, t]);

  const filtered = useMemo(() => {
    const q = norm(query);
    if (!q) return groups;
    return groups
      .map((g) => ({ ...g, tiles: g.tiles.filter((x) => norm(x.label).includes(q)) }))
      .filter((g) => g.tiles.length > 0);
  }, [groups, query]);

  // Enlarged text gets wider tiles: in a narrow one the longest word would shrink it back.
  const large = useLargeText();
  const textScale = useTextScale();
  const wanted = sizeClass === 'expanded' ? (large ? 6 : 8) : sizeClass === 'medium' ? (large ? 4 : 6) : large ? 3 : 4;
  const tileOf = (n: number) => (width > 0 ? Math.floor((width - CARD_PAD * 2 - GAP * (n - 1)) / n) : 0);
  // Fewer columns when the longest word («Исполнительская») would get too small to read; whoever
  // asked for larger text gets larger labels here too.
  const readable = large ? 14 : 10.5;
  const roomy = (n: number) => groups.every((g) => g.tiles.every((x) => (tileOf(n) - 2) / (longestWord(x.label) * labelEm(x.label)) >= readable));
  const fewest = large ? 2 : 3;
  let cols = wanted;
  while (width > 0 && cols > fewest && !roomy(cols)) cols -= 1;
  const tileW = tileOf(cols);
  // One size for all labels: the longest word («Интерактивные») has to fit its tile whole.
  // `typeSize` would lift 11.5–12.5 back to 13.
  const fit = Math.min(
    TILE_LABEL_SIZE,
    ...groups.flatMap((g) =>
      g.tiles.map((x) => fitLabelFontSize(x.label, (tileW - 2) / textScale, { base: TILE_LABEL_SIZE, min: 9 / textScale, em: labelEm(x.label) })),
    ),
  );
  const labelSize = fit < TILE_LABEL_SIZE ? Math.min(fit, 11) : fit;

  return (
    <Screen>
      <View style={styles.header}>
        <Text variant="display" accessibilityRole="header" style={styles.title}>
          {t('modules.screenTitle')}
        </Text>
        <SearchField value={query} onChangeText={setQuery} placeholder={t('modules.searchPlaceholder')} />
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {filtered.length === 0 ? (
          <EmptyState title={t('modules.searchEmpty')} action={{ label: t('modules.searchClear'), onPress: () => setQuery('') }} />
        ) : (
          filtered.map((g) => (
            <Card key={g.title} padded={false} style={styles.group}>
              <Text variant="heading" accessibilityRole="header" style={styles.groupTitle}>
                {g.title}
              </Text>
              <View style={styles.grid}>
                {g.tiles.map((tile) => (
                  <ModuleTile key={tile.key} tile={tile} width={tileW} fontSize={labelSize} />
                ))}
              </View>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

const TILE_LABEL_SIZE = 13;
/** Average width of a letter in the bold label, as a share of the size: Cyrillic is wider. */
const labelEm = (label: string) => (/[\u0400-\u04FF]/.test(label) ? 0.64 : 0.55);

function ModuleTile({ tile, width, fontSize }: { tile: Tile; width: number; fontSize: number }) {
  const { colors: c } = useTheme();
  return (
    <Pressable
      testID={`module-${tile.key}`}
      accessibilityRole="button"
      accessibilityLabel={tile.badge ? `${tile.label}, ${tile.badge}` : tile.label}
      onPress={() => router.push(tile.route as Href)}
      style={width ? { width } : styles.tileFallback}
    >
      {({ pressed }) => (
        <View style={[styles.tile, pressed && styles.pressed]}>
          <View style={[styles.circle, { backgroundColor: c.brand }]}>
            <Icon name={tile.icon} size={26} color={c.fgOnBrand} />
            {!!tile.badge && tile.badge > 0 && (
              <View style={styles.badge}>
                <CountBadge count={tile.badge} />
              </View>
            )}
          </View>
          <Text variant="caption" weight="600" numberOfLines={2} style={[styles.tileLabel, { fontSize, lineHeight: Math.ceil(fontSize * 1.27) }]}>
            {tile.label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { gap: 10, paddingTop: 8, paddingBottom: 14 },
  title: { paddingHorizontal: 4 },
  group: { marginBottom: 14, paddingHorizontal: CARD_PAD, paddingTop: 14, paddingBottom: 12 },
  groupTitle: { paddingHorizontal: 12, marginBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP, rowGap: 14 },
  tileFallback: { width: '24%' },
  tile: { alignItems: 'center', gap: 7 },
  pressed: { transform: [{ scale: 0.95 }] },
  circle: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { textAlign: 'center', letterSpacing: 0, alignSelf: 'stretch' },
  badge: { position: 'absolute', top: -4, right: -6 },
});
