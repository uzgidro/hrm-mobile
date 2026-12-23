// Side navigation of tablets (medium / expanded) in place of the tab bar: a floating glass
// panel. The root layout draws it beside EVERY signed-in screen, also over an opened module;
// the active row is `activeModule` (a detail page keeps its module lit).
// On top `visibleTabs`, below the web v2 catalogue sections (`visibleCatalog` →
// canAccessPage), so a person sees exactly what they see on a phone.
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuthStore } from '../store/authStore';
import { useTheme } from '../theme/ThemeProvider';
import { barGlass, radii } from '../theme/tokens';
import { Icon, type IconName } from './Icon';
import { Text } from '../ui/Text';
import { Blur } from '../ui/Blur';
import { CountBadge } from '../ui/CountBadge';
import { RAIL_MARGIN, useRailState } from '../ui/shellStore';
import { visibleTabs, tabRoute, TAB_META } from '../utils/tabs';
import { activeModule, catalogBySection, visibleCatalog } from '../utils/moduleCatalog';
import { useBreakpoint } from '../utils/responsive';
import { fitLabelFontSize } from '../utils/fitLabel';
import { useTextScale } from '../store/textSizeStore';
import { useNavSettings } from '../lib/navSettings';
import { menuBadgesQuery } from '../lib/menuBadges';
import { useWinter } from '@/lib/useWinter';
import { SnowRim } from '@/ui/winter/SnowRim';
import { SnowSpot } from '@/ui/winter/SnowSpot';

const PANEL_RADIUS = 36;
/** Room for a word in the folded rail: its width less the side padding. */
const FOLDED_TEXT = 92;

/** Width the rail takes from the screen beside it, with its margins. */
export function useRailWidth(): number {
  const { sizeClass } = useBreakpoint();
  const { left } = useSafeAreaInsets();
  return useRailState(sizeClass === 'expanded').width + RAIL_MARGIN + left;
}

// Eski import yo'li saqlanadi (yo'l endi `utils/tabs` da — sof, test qilinadi).
export { tabRoute };

export function NavRail() {
  const { user } = useAuthStore();
  const { colors: c } = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const { seg } = useGlobalSearchParams<{ seg?: string }>();
  const { sizeClass } = useBreakpoint();
  // Landshaft telefonda ham rail chiqadi — notch / status bar / home indicator ostida qolmasin.
  const insets = useSafeAreaInsets();
  const winter = useWinter();
  const { open: expanded, width, toggle } = useRailState(sizeClass === 'expanded');
  const navOverrides = useNavSettings();
  const { data: badges } = useQuery(menuBadgesQuery());

  const tabs = useMemo(
    () => visibleTabs(user),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, navOverrides],
  );
  // Tab sifatida allaqachon chiqqan sahifalar katalog bo'limida takrorlanmaydi.
  const sections = useMemo(
    () =>
      catalogBySection(
        visibleCatalog(user).filter(
          (m) => m.page !== 'home' && !(m.page === 'monitoring' && tabs.includes('monitoring')) && !(m.page === 'kpp' && tabs.includes('post')),
        ),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, navOverrides, tabs],
  );
  const docBadge = (badges?.orders ?? 0) + (badges?.letters ?? 0) + (badges?.documents ?? 0);

  const isActive = (route: string) => {
    const bare = route.replace('/(tabs)', '') || '/';
    return pathname === bare || pathname === route;
  };
  const currentModule = activeModule(pathname, seg);

  return (
    <View
      testID="nav-rail"
      style={{
        // Above the page beside it, or the page's own wallpaper cuts the rail's shadow off.
        zIndex: 1,
        paddingTop: RAIL_MARGIN + insets.top,
        paddingBottom: Math.max(RAIL_MARGIN, insets.bottom),
        paddingLeft: RAIL_MARGIN + insets.left,
      }}
    >
      <View style={styles.fill}>
      <View style={[styles.panel, barGlass(c), { width }]}>
      <Blur radius={PANEL_RADIUS} />
      <Pressable
        style={styles.toggle}
        onPress={toggle}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={t('common.all')}
      >
        <Icon name={expanded ? 'chevronLeft' : 'chevronRight'} size={18} color={c.fg} />
      </Pressable>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {tabs.map((key) => {
          const meta = TAB_META[key];
          const route = tabRoute(key);
          return (
            <Row
              key={key}
              testID={`rail-${key}`}
              icon={meta.icon}
              label={t(meta.labelKey)}
              route={route}
              active={isActive(route)}
              expanded={expanded}
              badge={key === 'documents' ? docBadge : undefined}
            />
          );
        })}

        {sections.length > 0 && <View style={[styles.divider, { backgroundColor: c.border }]} />}

        {sections.map((section) => (
          <View key={section.section} style={styles.section}>
            {expanded && (
              <Text variant="caption" tone="subtle" style={styles.sectionLabel}>
                {t(`modules.sections.${section.section}`)}
              </Text>
            )}
            {section.items.map((m) => (
              <Row
                key={m.page}
                testID={`rail-mod-${m.page}`}
                icon={m.icon}
                label={t(m.labelKey)}
                route={m.route}
                active={currentModule === m.page}
                expanded={expanded}
              />
            ))}
          </View>
        ))}
      </ScrollView>
      </View>
      {winter && <SnowRim width={width} />}
      </View>
    </View>
  );
}

function Row({
  icon,
  label,
  route,
  active,
  expanded,
  badge,
  testID,
}: {
  icon: IconName;
  label: string;
  route: string;
  active: boolean;
  expanded: boolean;
  badge?: number;
  testID: string;
}) {
  const { colors: c } = useTheme();
  const winter = useWinter();
  const color = active ? c.brandStrong : c.fg;
  // The longest word stays whole; `Text` multiplies by the person's text size.
  const scale = useTextScale();
  const folded = fitLabelFontSize(label, FOLDED_TEXT / scale, { base: 11, min: 9 / scale, em: 0.62 });
  return (
    <Pressable
      testID={testID}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={() => router.push(route as Href)}
      style={({ pressed }) => [
        styles.row,
        !expanded && styles.rowCollapsed,
        active && { backgroundColor: c.tabSpot },
        pressed && !active && { backgroundColor: c.press },
      ]}
    >
      {winter && active && <SnowSpot radius={radii.lg} tiles={expanded ? 3 : 1} />}
      <View style={styles.iconWrap}>
        <Icon name={icon} size={23} color={color} />
        {!!badge && badge > 0 && (
          <View style={styles.badge}>
            <CountBadge count={badge} max={9} />
          </View>
        )}
      </View>
      <Text
        variant="label"
        weight={active || !expanded ? '600' : '500'}
        numberOfLines={expanded ? 1 : 2}
        grow={expanded}
        style={[expanded ? styles.label : [styles.labelCollapsed, { fontSize: folded, lineHeight: folded * 1.25 }], { color }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: { flex: 1, borderRadius: PANEL_RADIUS, paddingTop: 10, overflow: 'hidden' },
  toggle: {
    alignSelf: 'flex-end',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  content: { paddingHorizontal: 6, paddingBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radii.lg,
    marginBottom: 2,
  },
  // Yig'ilgan rail (104px): ikonka ustida kichik markaziy yozuv.
  rowCollapsed: { flexDirection: 'column', gap: 3, paddingHorizontal: 0 },
  iconWrap: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -7, left: 14 },
  label: { flexShrink: 1 },
  labelCollapsed: { fontSize: 10.5, lineHeight: 13, letterSpacing: 0, textAlign: 'center', alignSelf: 'stretch' },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: 12, marginHorizontal: 8 },
  section: { marginBottom: 8 },
  sectionLabel: { marginBottom: 6, marginLeft: 12, marginTop: 4 },
});
