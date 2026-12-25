import { useEffect, type ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { Text } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import { useThemedStyles } from '../theme/ThemeProvider';
import { KeyboardAvoider } from './KeyboardAvoider';
import { ModalToasts } from './ToastHost';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '@/theme/typography';
import { sheetSurface } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { GroundContext } from '@/ui/cardContext';
import { trackWindow } from '@/services/actionLog/events';

/**
 * Ilova bo'ylab YAGONA dialog-oyna: overlay + karta + sarlavha + (ixtiyoriy
 * izoh) + kontent + "Bekor qilish / Tasdiqlash" qatori.
 *
 * NEGA: bu shakl qo'lda 7 marta takrorlangan edi (ReasonModal, BasisDecree,
 * ConfirmRegistration, DetailModals×2, TripMovements, SupportDetail) va
 * nusxalar bir-biridan FARQ qilardi — radius 16/18, padding 18/20,
 * gap 8/10/12, tugma radiusi 10/12, "Bekor" foni `c.cardBorder` yoki
 * `c.bg`+ramka. Foydalanuvchi buni bir ilovada turlicha ko'rinadigan
 * oynalar sifatida sezardi.
 *
 * ⚠️ Bundan tashqari ikkita nusxa mavzu tokenini chetlab o'tib overlay'ni
 * `rgba(0,0,0,0.6)` deb QATTIQ yozgan edi — bu `palettes.ts` dagi QORONG'I
 * mavzuning qiymati. Ya'ni yorug' mavzuda ular noto'g'ri (juda to'q) fon
 * ko'rsatardi. Bu yerda faqat `c.overlay` ishlatiladi.
 *
 * Bu komponent SOF PREZENTATSION: mutatsiya, validatsiya va tarjima
 * (sarlavha/tugma matni) chaqiruvchida qoladi. Faqat "Bekor qilish"
 * `common.cancel` dan olinadi, chunki u hamma joyda bir xil.
 */
export function ModalCard({
  visible,
  title,
  hint,
  children,
  confirmLabel,
  cancelLabel,
  disabled = false,
  busy = false,
  destructive = false,
  onClose,
  onSubmit,
  testID,
}: {
  visible: boolean;
  title: string;
  /** Sarlavha ostidagi kichik tushuntirish matni. */
  hint?: string;
  children?: ReactNode;
  confirmLabel: string;
  /** Standart — `common.cancel`. */
  cancelLabel?: string;
  /** Tasdiqlash o'chirilgan (masalan majburiy maydon bo'sh). */
  disabled?: boolean;
  /** So'rov ketmoqda — tugmada spinner, bosish bloklangan. */
  busy?: boolean;
  /** Buzuvchi amal (o'chirish/bekor qilish) — tugma qizil. */
  destructive?: boolean;
  onClose: () => void;
  onSubmit: () => void;
  testID?: string;
}) {
  const { t } = useTranslation();
  const styles = useThemedStyles(makeStyles);
  useEffect(() => {
    if (visible) trackWindow(title);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      {/* Bu oynalarning KO'PIDA matn maydoni bor (kelishuv izohi, rad etish
          sababi, devonxona raqami, safar harakati). Modal ota-ekrandagi
          KeyboardAvoidingView ni MEROS OLMAYDI — shu sababli klaviatura
          kartani ham, "Bekor / Tasdiqlash" tugmalarini ham yopib qo'yardi.
          Bitta o'rash 7 ta dialogni birdan tuzatadi. */}
      <KeyboardAvoider style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          {!!hint && <Text style={styles.hint}>{hint}</Text>}
          <GroundContext.Provider value="sheet">{children}</GroundContext.Provider>
          <View style={styles.btns}>
            <Button
              label={cancelLabel ?? t('common.cancel')}
              variant="soft"
              onPress={onClose}
              style={styles.btn}
              testID={testID ? `${testID}-cancel` : undefined}
            />
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              onPress={onSubmit}
              disabled={disabled}
              loading={busy}
              style={styles.btn}
              testID={testID}
            />
          </View>
        </View>
        <ModalToasts visible={visible} />
      </KeyboardAvoider>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
    card: { ...sheetSurface(c), width: '100%', maxWidth: 480, borderRadius: 34, padding: 22, gap: 12 },
    title: { fontSize: 20, lineHeight: 26, ...ff('900'), color: c.text },
    hint: { fontSize: 15, lineHeight: 20, color: c.textSecondary },
    btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
    btn: { flexGrow: 1, flexBasis: '40%' },
  });
