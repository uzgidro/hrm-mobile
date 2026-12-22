// Full-screen "applying an OTA update" gate. The native splash covers only a
// quick check (SPLASH_MAX_MS in useAuthBootstrap); without this the login screen
// would render underneath a longer one and then reload out from under the user.
// _layout mounts this above the navigator (same pattern as LockOverlay) and it
// self-selects visibility from otaGateStore's phase — 'idle' renders nothing,
// any other phase covers the screen with the app logo/name and a
// phase-appropriate message.
import { View, StyleSheet, ActivityIndicator } from 'react-native';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { useOtaGateStore } from '@/store/otaGateStore';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Wallpaper } from '@/ui/Wallpaper';

export default function UpdatingOverlay() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const phase = useOtaGateStore((s) => s.phase);

  if (phase === 'idle') return null;

  const message = phase === 'downloading' ? t('ota.downloading') : t('ota.checking');

  return (
    <View style={[StyleSheet.absoluteFill, styles.fill]}>
      <Wallpaper />
      <View style={styles.logoWrapper}>
        <View style={styles.logoCircle}>
          <Text style={styles.logoText}>HR</Text>
        </View>
        <Text style={styles.appName}>{t('auth.appName')}</Text>
      </View>
      <ActivityIndicator size="large" color={colors.brandStrong} style={styles.spinner} />
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    fill: {
      zIndex: 1000,
      elevation: 1000,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 24,
    },
    logoWrapper: { alignItems: 'center', marginBottom: 32 },
    logoCircle: {
      width: 84,
      height: 84,
      borderRadius: 26,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
    },
    logoText: { fontSize: 30, ...ff('900'), color: '#fff' },
    appName: { fontSize: 23, ...ff('900'), color: c.text },
    spinner: { marginBottom: 16 },
    message: { fontSize: 14, color: c.textSecondary, textAlign: 'center', ...ff('700') },
  });
