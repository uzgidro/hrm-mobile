import type { ReactNode } from 'react';
import { View, ScrollView, StyleSheet, Image, TouchableOpacity, Linking, Share } from 'react-native';
import { Text } from '@/ui/scaled';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon, IconName } from '@/components/Icon';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { getApiErrorMessage, toApiError } from '@/api/errors';
import { isHttpUrl } from '@/utils/safeUrl';
import { formatUzPhone, telUrl } from '@/utils/phone';
import { confirm } from '@/lib/confirm';
import { visitorDetailQuery } from '../api/queries';
import { useDeleteVisitor } from '../api/mutations';
import { InvitationsSection } from './InvitationsSection';
import { toast } from '@/lib/toast';
import { goBackOr } from '@/lib/goBack';
import type { Visitor } from '@/types';
import { useSensitiveScreen } from '@/lib/screenPrivacy';

function Row({ icon, label, value, styles, colors, onPress }: {
  icon: IconName; label: string; value?: string | null; styles: any; colors: ThemeColors; onPress?: () => void;
}) {
  if (!value) return null;
  const Wrap: any = onPress ? TouchableOpacity : View;
  return (
    <Wrap style={styles.row} {...(onPress ? { onPress, activeOpacity: 0.7, accessibilityRole: 'link' } : {})}>
      <View style={styles.rowIcon}><Icon name={icon} size={18} color={colors.textSecondary} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
    </Wrap>
  );
}

// The body of the visitor detail — extracted so it can render either as the
// pushed route's content (phone, `embedded` falsy) or embedded inside the
// tablet split-view's right pane (`embedded` truthy). Embedded mode drops the
// safe-area root (the split pane already sits inside the list screen's own
// safe area) and hides the header's back button (there's nothing to "back" to
// inside a split pane). Mirrors OrderDetailView (T13) / LetterDetailView 1:1.
export function VisitorDetailView({ id, embedded = false }: { id: number; embedded?: boolean }) {
  // Mehmon hujjati (pasport/JShShIR) — skrinshot yopiq; planshetda ro'yxat ichida ham.
  useSensitiveScreen();
  const { t } = useTranslation();
  const visitorId = id;
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const del = useDeleteVisitor();
  // Once deleted, the visitor's query was dropped from the cache
  // (`afterVisitorDeleted`) — this still-mounted view must not re-create and
  // refetch it (404). The last data stays until the screen closes / the split
  // list selects another visitor.
  const deleted = del.isSuccess && del.variables === visitorId;
  const { data: v, isLoading, isError, error, refetch } = useQuery({
    ...visitorDetailQuery(visitorId),
    enabled: !!visitorId && !deleted,
    placeholderData: deleted ? (prev: Visitor | undefined) => prev : undefined,
  });

  const active = v?.is_active !== false;
  // Ro'yxat bergan qator ba'zan alohida GET'da 404 qaytaradi (server ma'lumoti).
  // Yozuv yuklanmagan bo'lsa tahrir/o'chirish tugmalari ko'rsatilmaydi — ular
  // mavjud bo'lmagan mehmonga amal taklif qilardi.
  const loaded = !!v && !isError;
  const notFound = toApiError(error).status === 404;

  const onDelete = async () => {
    const ok = await confirm({
      title: t('visitors.deleteTitle'),
      message: t('visitors.deleteConfirm'),
      confirmLabel: t('visitors.deleteConfirmAction'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (!ok) return;
    del.mutate(visitorId, {
      // Deep link (no history) → the guests list instead of a GO_BACK error;
      // inside the split view the refreshed list selects the next visitor.
      onSuccess: () => {
        if (!embedded) goBackOr('/(tabs)/mehmonlar');
      },
      onError: (e) => toast.error(getApiErrorMessage(e, t('visitors.deleteError'))),
    });
  };

  // Embedded (split-view pane): no safe-area root — the outer list screen's
  // Screen/SafeAreaView already owns the insets. Routed (pushed screen): the
  // same top safe-area root as before. A plain function (not a component
  // defined during render) so children keep their identity/state across
  // re-renders instead of being torn down and remounted.
  const renderRoot = (children: ReactNode) =>
    embedded ? (
      <View style={styles.embeddedRoot}>{children}</View>
    ) : (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {children}
      </SafeAreaView>
    );

  return renderRoot(
    <>
      <View style={styles.header}>
        {embedded ? (
          <View style={styles.backBtn} />
        ) : (
          <TouchableOpacity onPress={() => goBackOr('/(tabs)/mehmonlar')} style={styles.backBtn} hitSlop={10}>
            <Icon name="chevronLeft" size={24} color={colors.text} />
          </TouchableOpacity>
        )}
        <View style={styles.titleRow}>
          <Text style={styles.headerTitle} numberOfLines={1}>{t('visitors.detailTitle')}</Text>
        </View>
        <View style={styles.rightSlot}>
          {loaded && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => router.push({ pathname: '/mehmon-form', params: { id: String(visitorId) } })}
                testID="visitor-edit"
                activeOpacity={0.7}
                hitSlop={8}
                style={[styles.headerAction, { backgroundColor: colors.primarySoft }]}
              >
                <Icon name="edit" size={20} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onDelete}
                testID="visitor-delete"
                disabled={del.isPending}
                activeOpacity={0.7}
                hitSlop={8}
                style={[styles.headerAction, { backgroundColor: colors.primarySoft }, del.isPending && { opacity: 0.5 }]}
              >
                <Icon name="trash" size={20} color={colors.error} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>

      {notFound ? (
        <EmptyState icon="guest" title={t('errors.visitor_not_found')} message={t('visitors.notFoundHint')} />
      ) : isError || (!isLoading && !v) ? (
        <ErrorState message={getApiErrorMessage(error, t('errors.refreshFailed'))} onRetry={() => refetch()} />
      ) : isLoading || !v ? (
        <LoadingView />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.hero}>
            <EmployeeAvatar emp={v} size={96} />
            <Text style={styles.name}>{v.legal_name || t('visitors.nameFallback')}</Text>
            {!!(v.organization_name || v.job_position) && (
              <Text style={styles.sub}>{[v.organization_name, v.job_position].filter(Boolean).join(' · ')}</Text>
            )}
            <View style={[styles.badge, { backgroundColor: active ? colors.successSoft : colors.errorSoft }]}>
              <Text style={[styles.badgeText, { color: active ? colors.success : colors.error }]}>
                {active ? t('visitors.permitActive') : t('visitors.statusInactive')}
              </Text>
            </View>
          </View>

          {!!v.qr_path && (
            <View style={styles.qrCard}>
              <Image source={{ uri: v.qr_path }} style={styles.qr} resizeMode="contain" />
              {!!v.card_no && <Text style={styles.cardNo}>{t('visitors.cardNo', { value: v.card_no })}</Text>}
              <View style={styles.qrActions}>
                <TouchableOpacity style={styles.qrBtn} activeOpacity={0.85} onPress={() => { if (isHttpUrl(v.qr_path)) void Linking.openURL(v.qr_path); }}>
                  <Icon name="arrowDown" size={17} color={colors.primary} />
                  <Text style={styles.qrBtnText}>{t('visitors.qrDownload')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.qrBtn}
                  activeOpacity={0.85}
                  onPress={() => Share.share({ message: `${t('visitors.qrShareMessage', { name: v.legal_name || t('visitors.nameFallback') })}\n${v.qr_path}`, url: v.qr_path! })}
                >
                  <Icon name="mail" size={17} color={colors.primary} />
                  <Text style={styles.qrBtnText}>{t('visitors.qrShare')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.card}>
            <Row icon="phone" label={t('visitors.fieldPhone')} value={formatUzPhone(v.phone_number)} onPress={telUrl(v.phone_number) ? () => { void Linking.openURL(telUrl(v.phone_number)).catch(() => {}); } : undefined} styles={styles} colors={colors} />
            <Row icon="mail" label={t('visitors.fieldTelegram')} value={v.telegram_username ? `@${v.telegram_username.replace(/^@/, '')}` : ''} styles={styles} colors={colors} />
            <Row icon="idcard" label={t('visitors.fieldPin')} value={v.personal_identification_number} styles={styles} colors={colors} />
          </View>

          <Text style={styles.sectionLabel}>{t('visitors.hostSection')}</Text>
          <View style={styles.card}>
            <Row icon="user" label={t('visitors.fieldHost')} value={v.host_employee_name} styles={styles} colors={colors} />
            <Row icon="phone" label={t('visitors.fieldHostPhone')} value={v.host_employee_internal_phone} styles={styles} colors={colors} />
            <Row icon="building" label={t('visitors.fieldBranch')} value={v.organization_branch?.name} styles={styles} colors={colors} />
          </View>

          <Text style={styles.sectionLabel}>{t('visitors.permitSection')}</Text>
          <View style={styles.card}>
            <Row icon="calendar" label={t('visitors.fieldValidFrom')} value={v.valid_from ? dayjs(v.valid_from).format('DD.MM.YYYY HH:mm') : ''} styles={styles} colors={colors} />
            <Row icon="calendar" label={t('visitors.fieldValidUntil')} value={v.valid_until ? dayjs(v.valid_until).format('DD.MM.YYYY HH:mm') : ''} styles={styles} colors={colors} />
            <Row icon="clock" label={t('visitors.fieldLastVisit')} value={v.last_visit_time ? dayjs(v.last_visit_time).format('DD.MM.YYYY HH:mm') : ''} styles={styles} colors={colors} />
            <Row icon="checklist" label={t('visitors.fieldVisitCount')} value={v.visit_count != null ? String(v.visit_count) : ''} styles={styles} colors={colors} />
          </View>
          <InvitationsSection visitorId={visitorId} visitorName={v.legal_name || t('visitors.nameFallback')} />
          <View style={{ height: 24 }} />
        </ScrollView>
      )}
    </>,
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    embeddedRoot: { flex: 1, backgroundColor: c.bg },

    header: {
      flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 4,
    },
    backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
    titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 2 },
    headerTitle: { fontSize: 19, ...ff('900'), color: c.text, flexShrink: 1 },
    rightSlot: { minWidth: 38, alignItems: 'flex-end', justifyContent: 'center' },
    headerAction: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },

    content: { paddingHorizontal: 16, paddingBottom: 24 },

    hero: { alignItems: 'center', paddingVertical: 8, marginBottom: 12 },
    name: { fontSize: 20, ...ff('900'), color: c.text, marginTop: 12, textAlign: 'center' },
    sub: { fontSize: 13, color: c.textSecondary, marginTop: 4, textAlign: 'center', ...ff('700') },
    badge: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 10 },
    badgeText: { fontSize: 12, ...ff('800') },

    qrCard: { backgroundColor: c.card, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder, padding: 16, alignItems: 'center', marginBottom: 12, gap: 10 },
    qr: { width: 180, height: 180, backgroundColor: 'white', borderRadius: 8 },
    cardNo: { fontSize: 13, color: c.textSecondary, ...ff('700') },
    qrActions: { flexDirection: 'row', gap: 10, alignSelf: 'stretch', marginTop: 4 },
    qrBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11, borderRadius: 12, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary },
    qrBtnText: { fontSize: 14, ...ff('800'), color: c.primary },

    sectionLabel: { fontSize: 12, ...ff('800'), color: c.textMuted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, marginLeft: 4 },
    card: { backgroundColor: c.card, borderRadius: 16, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder, paddingHorizontal: 14, marginBottom: 12 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    rowIcon: { width: 26, alignItems: 'center' },
    rowLabel: { fontSize: 11, color: c.textMuted, ...ff('700') },
    rowValue: { fontSize: 14, color: c.text, ...ff('700'), marginTop: 1 },
  });
