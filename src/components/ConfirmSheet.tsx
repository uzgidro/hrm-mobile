// Reusable bottom-sheet confirmation dialog, styled like the rest of the app —
// the in-app replacement for the plain two-button OS `Alert` (title, msg, [cancel,
// confirm]). A soft brand/danger circle with an icon, a title, an optional
// message, a filled action button and a quiet cancel button.
//
// Presentational + controlled: the parent owns `visible` and the callbacks.
// `destructive` tints the action button (and icon circle) with the error color
// for irreversible actions (logout, delete). `icon` defaults to a question mark
// glyph when omitted.
import { ActionCapture } from '@/services/actionLog/ActionCapture';
import { trackWindow } from '@/services/actionLog/events';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/ui/scaled';
import { useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { IconName } from '@/components/Icon';
import { radii, sheetSurface } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { IconCircle } from '@/ui/IconCircle';
import { SHEET_INSET } from '@/ui/Sheet';
import { useBreakpoint } from '@/utils/responsive';

interface Props {
  visible: boolean;
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel: string;
  icon?: IconName;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  icon = 'help',
  destructive = false,
  onConfirm,
  onCancel,
}: Props) {
  const styles = useThemedStyles(makeStyles);
  const bp = useBreakpoint();

  // Use Modal with animationType="fade": the modal window (and its dim) appears
  // in place rather than sliding the whole window — including a grey scrim — up
  // from the bottom (Android's "slide" artifact). The backdrop fades with the
  // window; only the SHEET slides up, via our own Animated translateY, so it
  // still reads as a bottom sheet without the grey strip rising underneath.
  const [anim] = useState(() => new Animated.Value(0));
  const translateY = useMemo(
    () => anim.interpolate({ inputRange: [0, 1], outputRange: [400, 0] }),
    [anim]
  );

  useEffect(() => {
    if (visible) trackWindow(title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  useEffect(() => {
    if (!visible) {
      anim.setValue(0);
      return;
    }
    Animated.timing(anim, { toValue: 1, duration: 220, useNativeDriver: true }).start();
  }, [visible, anim]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <ActionCapture>
      {/* Tapping the dimmed backdrop dismisses (same as cancel). */}
      <Pressable style={[styles.fill, styles.backdrop, bp.isTablet && styles.fillCentered]} onPress={onCancel}>
        {/* Stop propagation so taps inside the sheet don't dismiss it. */}
        <Animated.View style={[{ transform: [{ translateY: bp.isTablet ? 0 : translateY }] }, bp.isTablet && styles.dialogWrap]}>
          <Pressable style={[styles.sheet, bp.isTablet && styles.sheetTablet]} onPress={() => {}}>
            <IconCircle icon={icon} size={64} tone={destructive ? 'danger' : 'solid'} />

            <Text style={styles.title}>{title}</Text>
            {message ? <Text style={styles.message}>{message}</Text> : null}

            <Button
              testID="confirm-sheet-confirm"
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              size="lg"
              full
              onPress={onConfirm}
              style={styles.confirm}
            />
            <Button testID="confirm-sheet-cancel" label={cancelLabel} variant="soft" size="lg" full onPress={onCancel} />
          </Pressable>
        </Animated.View>
      </Pressable>
      </ActionCapture>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    // Fills the screen, anchors the sheet to the bottom, and carries the dim —
    // Modal's fade animation cross-fades the whole window (dim included) in
    // place, so no grey scrim slides up from the bottom.
    fill: { flex: 1, justifyContent: 'flex-end' },
    fillCentered: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
    backdrop: { backgroundColor: c.overlay },
    dialogWrap: { width: '100%', maxWidth: 420, alignItems: 'stretch' },
    sheet: {
      ...sheetSurface(c),
      borderRadius: radii.sheet,
      margin: SHEET_INSET,
      paddingHorizontal: 22,
      paddingTop: 26,
      paddingBottom: 22,
      alignItems: 'center',
      gap: 10,
    },
    sheetTablet: { alignSelf: 'stretch', margin: 0 },
    title: { fontSize: 22, lineHeight: 28, ...ff('900'), color: c.text, textAlign: 'center', marginTop: 6 },
    message: { fontSize: 15, lineHeight: 21, color: c.textSecondary, textAlign: 'center' },
    confirm: { marginTop: 10 },
  });
