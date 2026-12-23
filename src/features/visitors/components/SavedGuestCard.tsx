import { Image, StyleSheet, TouchableOpacity, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Text } from '@/ui/scaled';
import { Icon } from '@/components/Icon';
import { glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { Visitor } from '@/types';
import { openVisitorQr, shareVisitorQr } from '../utils/qr';

/** A guest just registered, with the QR code to send to them. */
export function SavedGuestCard({ visitor: v }: { visitor: Visitor }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.card} testID={`visitor-saved-${v.id}`}>
      {!!v.qr_path && (
        <Image source={{ uri: v.qr_path }} style={styles.qr} resizeMode="contain" accessibilityLabel={t('visitors.qrShareMessage', { name: v.legal_name })} />
      )}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>{v.legal_name || t('visitors.nameFallback')}</Text>
        {!!v.organization_name && <Text style={styles.sub} numberOfLines={1}>{v.organization_name}</Text>}
        {v.qr_path ? (
          <>
            <TouchableOpacity style={styles.btn} activeOpacity={0.85} onPress={() => shareVisitorQr(v)}>
              <Icon name="mail" size={16} color={colors.brandStrong} />
              <Text style={styles.btnText}>{t('visitors.qrShare')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.btn} activeOpacity={0.85} onPress={() => openVisitorQr(v)}>
              <Icon name="arrowDown" size={16} color={colors.brandStrong} />
              <Text style={styles.btnText}>{t('visitors.qrDownload')}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <Text style={styles.sub}>{t('visitors.qrMissing')}</Text>
        )}
      </View>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 28, ...glass(c, { soft: true }), marginBottom: 12 },
    // White on purpose in the dark theme too: scanners need the contrast.
    qr: { width: 124, height: 124, borderRadius: 8, backgroundColor: 'white' },
    body: { flex: 1, gap: 6 },
    name: { fontSize: 15, ...ff('800'), color: c.text },
    sub: { fontSize: 12, ...ff('700'), color: c.textSecondary },
    btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 22, backgroundColor: c.primarySoft, borderWidth: 1, borderColor: c.primary },
    btnText: { fontSize: 13, ...ff('800'), color: c.brandStrong, flexShrink: 1 },
  });
