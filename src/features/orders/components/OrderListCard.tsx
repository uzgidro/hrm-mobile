import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { router } from 'expo-router';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { OrderAct } from '@/types';
import { statusMeta, statusColor } from '@/utils/orderStatus';

// One row of the orders list. `action` = "sizdan amal kutilmoqda" (derived by
// the list screen via needsMyAction) which highlights the card border + tag.
// `onPress`/`selected` are injectable so the tablet-landscape split view (the
// list screen) can swap the default push-navigation for setting the selected
// id + highlighting the active row; existing phone/portrait callers pass
// neither and keep today's push behavior unchanged.
export function OrderListCard({
  order, action, unseen, onPress, selected,
}: {
  order: OrderAct;
  action: boolean;
  /** Hech ochilmagan yoki oxirgi ochilishdan keyin O'ZGARGAN (web `rowIsUnseen`). */
  unseen?: boolean;
  onPress?: () => void;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const meta = statusMeta(order.status);
  const sc = statusColor(meta.kind, colors);
  const handlePress =
    onPress ?? (() => router.push({ pathname: '/order-detail', params: { id: String(order.id) } }));

  return (
    <TouchableOpacity
      style={[styles.card, action && styles.cardAction, selected && styles.cardSelected]}
      onPress={handlePress}
      activeOpacity={0.8}
    >
      <View style={styles.cardTop}>
        {unseen && !action && <View style={styles.unseenDot} testID="order-unseen-dot" />}
        <Text style={styles.cardCategory} numberOfLines={1} grow>
          {order.category_rel?.name || t('orders.fallbackTitle')}
          {order.act_number ? `  №${order.act_number}` : ''}
        </Text>
        <View style={[styles.badge, { backgroundColor: sc.bg }]}>
          <Text style={[styles.badgeText, { color: sc.fg }]}>{meta.label}</Text>
        </View>
      </View>

      {!!order.description && (
        <Text style={styles.cardDesc} numberOfLines={2}>{order.description}</Text>
      )}

      <View style={styles.cardMeta}>
        <Text style={styles.cardMetaText}>
          {order.employee?.legal_name || order.submitter?.legal_name || ''}
        </Text>
        {/* Web BuyruqlarTable parity: the decree DATE (act_date) once set, else created. */}
        {!!(order.act_date || order.created_at) && (
          <Text style={[styles.cardMetaText, { flexShrink: 0 }]}>{dayjs(order.act_date || order.created_at).format('DD.MM.YYYY')}</Text>
        )}
      </View>

      {action && (
        <View style={styles.actionTag}>
          <Text style={styles.actionTagText}>{t('orders.actionExpected')}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: {
      ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginBottom: 10, gap: 8,
    },
    cardAction: { borderColor: c.warning },
    unseenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary },
    cardSelected: { outlineColor: c.brandStrong, outlineWidth: 2, outlineStyle: 'solid' },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardCategory: { flexGrow: 1, flexShrink: 1, flexBasis: 110, fontSize: 15, ...ff('800'), color: c.text },
    // A long status goes to a line of its own instead of leaving the card.
    badge: { maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 13 },
    badgeText: { fontSize: 11, ...ff('800') },
    cardDesc: { fontSize: 13, color: c.textSecondary, lineHeight: 18, ...ff('700') },
    cardMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
    cardMetaText: { flexShrink: 1, fontSize: 12, color: c.textMuted, ...ff('700') },

    actionTag: { alignSelf: 'flex-start', backgroundColor: c.warningSoft, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 4 },
    actionTagText: { fontSize: 11, ...ff('800'), color: c.warning },
  });
