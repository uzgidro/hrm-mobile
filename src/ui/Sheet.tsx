// Sheet: a rounded panel 8 px from the edges on a phone, a centred window on a tablet. The
// title stands in the middle between «close» and the free corner.
import React, { useEffect } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/ThemeProvider';
import { radii, sheetSurface } from '@/theme/tokens';
import { useBreakpoint } from '@/utils/responsive';
import { GroundContext } from './cardContext';
import { Text } from './Text';
import { IconButton } from './IconButton';
import { ModalToasts } from '@/components/ToastHost';
import { WEB_BREAK } from './webText';
import { sheetClosed, sheetOpened } from './sheetStore';
import { trackWindow } from '@/services/actionLog/events';

export const SHEET_INSET = 8;

export function Sheet({
  visible,
  onClose,
  title,
  children,
  scroll = false,
}: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  /**
   * Mazmun panel balandligidan (90%) oshsa skroll. Varaq o'zi skroll qilmaydi — uzun forma /
   * tafsilotda pastdagi tugmalar ekrandan tushib qolardi (jonli sinov 2026-10-06). Ichida o'z
   * ScrollView/FlatList bor varaqlar `false` qoldiradi (ichma-ich skroll bo'lmasin).
   */
  scroll?: boolean;
}) {
  const { colors: c } = useTheme();
  const { t } = useTranslation();
  const { sizeClass } = useBreakpoint();
  const insets = useSafeAreaInsets();
  const centered = sizeClass !== 'compact';
  useEffect(() => {
    if (!visible) return undefined;
    sheetOpened();
    return sheetClosed;
  }, [visible]);
  useEffect(() => {
    if (visible) trackWindow(title);
    // The title may load later; one opening is one event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <Modal visible={visible} transparent animationType={centered ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.backdrop, { backgroundColor: c.overlay }, centered ? styles.center : [styles.bottom, { paddingTop: insets.top + 12 }]]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View
          style={[
            styles.panel,
            sheetSurface(c),
            centered ? styles.panelCentered : [styles.panelBottom, { marginBottom: Math.max(SHEET_INSET, insets.bottom - 14) }],
          ]}
        >
          <GroundContext.Provider value="sheet">
            {title ? (
              <View style={styles.header}>
                <IconButton icon="close" onPress={onClose} accessibilityLabel={t('common.close')} />
                <Text variant="heading" numberOfLines={2} accessibilityRole="header" style={[styles.title, WEB_BREAK]}>
                  {title}
                </Text>
                <View style={styles.corner} />
              </View>
            ) : (
              !centered && <View style={[styles.grabber, { backgroundColor: c.borderStrong }]} />
            )}
            {scroll ? (
              <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                {children}
              </ScrollView>
            ) : (
              children
            )}
          </GroundContext.Provider>
        </View>
        {/* Toast'lar varaq USTIDA: ildizdagi ToastHost'ni Modal yopib qo'yadi. */}
        <ModalToasts visible={visible} />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  scroll: { flexShrink: 1 },
  center: { alignItems: 'center', justifyContent: 'center', padding: 32 },
  bottom: { justifyContent: 'flex-end' },
  panel: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 18, borderRadius: radii.sheet },
  panelCentered: { width: '100%', maxWidth: 560, maxHeight: '88%', paddingHorizontal: 20 },
  panelBottom: { marginHorizontal: SHEET_INSET, maxHeight: '94%' },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginBottom: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { flex: 1, minWidth: 0, textAlign: 'center' },
  corner: { width: 44 },
});
