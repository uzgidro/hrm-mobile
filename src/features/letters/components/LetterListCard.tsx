import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { router } from 'expo-router';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { Letter } from '@/types';
import { letterDisplayNumber, letterStatusMeta, letterTypeLabel, statusColor } from '@/utils/letterStatus';

// One row of the letters list. `action` = the current user's signature is
// pending (derived by the list screen via canSignLetter) which highlights the
// card border + tag. useTranslation() re-renders the util-sourced status/type
// labels on a language switch. `onPress`/`selected` are injectable so the
// tablet-landscape split view (LettersListScreen) can swap the default push
// navigation for `setSelectedId` + a selected-row highlight; phone/portrait
// callers get the same push-to-detail behavior as before by omitting them.
export function LetterListCard({
  letter,
  action,
  unseen,
  onPress,
  selected,
}: {
  letter: Letter;
  action: boolean;
  /** Hech ochilmagan yoki oxirgi ochilishdan keyin O'ZGARGAN (web `rowIsUnseen`). */
  unseen?: boolean;
  onPress?: () => void;
  selected?: boolean;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const meta = letterStatusMeta(letter);
  const sc = statusColor(meta.kind, colors);
  const num = letterDisplayNumber(letter);

  return (
    <TouchableOpacity
      style={[styles.card, action && styles.cardAction, selected && styles.cardSelected]}
      onPress={onPress ?? (() => router.push({ pathname: '/letter-detail', params: { id: String(letter.id) } }))}
      activeOpacity={0.8}
    >
      <View style={styles.cardTop}>
        {/* Web `rowIsUnseen`: amal kutayotgan YOKI o'zgargan hujjat ajralib
            turadi — avval mobilда faqat AMAL belgilanardi. */}
        {unseen && !action && <View style={styles.unseenDot} testID="letter-unseen-dot" />}
        <Text style={styles.cardType} numberOfLines={1} grow>
          {letterTypeLabel(letter.letter_type)}{num ? `  №${num}` : ''}
        </Text>
        <View style={[styles.badge, { backgroundColor: sc.bg }]}>
          <Text style={[styles.badgeText, { color: sc.fg }]}>{meta.label}</Text>
        </View>
      </View>

      {!!letter.description && <Text style={styles.cardDesc} numberOfLines={2}>{letter.description}</Text>}

      <View style={styles.cardMeta}>
        <Text style={styles.cardMetaText} numberOfLines={1} grow>
          {letter.creator_employee?.legal_name || letter.submitter?.legal_name || ''}
        </Text>
        {/* Web letters/helpers.js:88 parity: the REGISTRATION date once the
            chancellery stamped it, else the document date, else created. */}
        {!!(letter.registered_date || letter.letter_date || letter.created_at) && (
          <Text style={styles.cardMetaText}>
            {dayjs(letter.registered_date || letter.letter_date || letter.created_at).format('DD.MM.YYYY')}
          </Text>
        )}
      </View>

      {action && (
        <View style={styles.actionTag}>
          <Text style={styles.actionTagText}>{t('letters.actionPending')}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: { ...glass(c, { soft: true }), borderRadius: 30, padding: 16, marginBottom: 10, gap: 8 },
    cardAction: { borderColor: c.warning },
    unseenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.primary },
    cardSelected: { outlineColor: c.brandStrong, outlineWidth: 2, outlineStyle: 'solid' },
    cardTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardType: { flexGrow: 1, flexShrink: 1, flexBasis: 110, fontSize: 15, ...ff('800'), color: c.text },
    // A long status goes to a line of its own instead of leaving the card.
    badge: { maxWidth: '100%', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 13 },
    badgeText: { fontSize: 11, ...ff('800') },
    cardDesc: { fontSize: 13, color: c.textSecondary, lineHeight: 18, ...ff('700') },
    cardMeta: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
    cardMetaText: { fontSize: 12, color: c.textMuted, flexShrink: 1, ...ff('700') },
    actionTag: { alignSelf: 'flex-start', backgroundColor: c.warningSoft, borderRadius: 13, paddingHorizontal: 9, paddingVertical: 4 },
    actionTagText: { fontSize: 11, ...ff('800'), color: c.warning },
  });
