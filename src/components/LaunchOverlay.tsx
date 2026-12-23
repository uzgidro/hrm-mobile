// The launch screen: Tomchi in motion from the moment the native splash (a still picture)
// can go until the first screen is known, including a pending OTA update. _layout mounts it
// above the navigator, so nothing under it shows early. It adds no waiting of its own.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useOtaGateStore } from '@/store/otaGateStore';
import { Text } from '@/ui';
import { Tomchi } from '@/ui/mascot/Tomchi';
import { Wallpaper } from '@/ui/Wallpaper';

/** A quick launch shows no words: they would be gone before they are read. */
export const LAUNCH_TEXT_MS = 1500;

export default function LaunchOverlay() {
  const { t } = useTranslation();
  const phase = useOtaGateStore((s) => s.phase);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), LAUNCH_TEXT_MS);
    return () => clearTimeout(timer);
  }, []);

  const downloading = phase === 'downloading' || phase === 'reloading';
  const label = downloading ? t('ota.downloading') : slow ? t(phase === 'checking' ? 'ota.checking' : 'ota.opening') : undefined;

  return (
    <Animated.View testID="launch-overlay" exiting={FadeOut.duration(180)} style={[StyleSheet.absoluteFill, styles.fill]}>
      <Wallpaper />
      <View accessible accessibilityRole="progressbar" accessibilityLabel={label ?? t('ota.opening')} accessibilityState={{ busy: true }}>
        <Tomchi mood="loading" size={140} />
        {/* Out of the flow: Tomchi must not jump when the words come. */}
        <View style={styles.words}>
          {label ? <Text variant="label" tone="muted" style={styles.word}>{label}</Text> : null}
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: { zIndex: 1000, elevation: 1000, alignItems: 'center', justifyContent: 'center' },
  words: { position: 'absolute', top: '100%', left: -60, right: -60, paddingTop: 12 },
  word: { textAlign: 'center' },
});
