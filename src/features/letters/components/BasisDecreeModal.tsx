import { useState } from 'react';
import { StyleSheet, TouchableOpacity } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { getApiErrorMessage } from '@/api/errors';
import { DatePickerModal } from '@/components/DatePicker';
import { ModalCard } from '@/components/ModalCard';
import { useSetBasisDecree } from '../api/mutations';

// ASOS BUYRUQ oynasi — KADR safarga buyruq raqami va sanasini kiritadi
// (`utils/tripStatus.canSetBasisDecree` ruxsat bersa). Buyruq raqami ko'pincha
// safar YAKUNLANGACH ma'lum bo'ladi, shu bois backendда bosqich cheklovi yo'q.
//
// IKKALA maydon ham MAJBURIY: bo'sh sana bilan yuborilsa backend 422 beradi,
// shuning uchun tugma shu yergacha o'chirilgan turadi.
//
// Yonidagi `ReasonModal` / `ConfirmRegistrationModal` kabi ALOHIDA komponent:
// o'z holati (raqam/sana/pikcher) faqat shu oynaga tegishli va tashqarida
// kerak emas — `LetterDetailView` da ular 4 ta ortiqcha `useState` edi.
export function BasisDecreeModal({
  letterId,
  visible,
  initialNumber,
  initialDate,
  onClose,
  onSaved,
}: {
  letterId: number;
  visible: boolean;
  /** Mavjud qiymatlar — tahrirlashda oyna ular bilan ochiladi. */
  initialNumber?: string | null;
  initialDate?: string | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const saveM = useSetBasisDecree(letterId);

  const [number, setNumber] = useState(initialNumber ?? '');
  const [date, setDate] = useState<string | null>(initialDate ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  // Server xatosi oyna ICHIDA (toast RN Modal ostida ko'rinmasdi).
  const [error, setError] = useState<string | null>(null);

  // Oyna har ochilganda joriy qiymatlardan boshlansin. `visible` false dan
  // true ga o'tgan payt qayta seed qilamiz — aks holda ikkinchi ochilishda
  // oldingi kiritilgan matn qolib ketardi.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setError(null);
      setNumber(initialNumber ?? '');
      setDate(initialDate ?? null);
    }
  }

  const canSave = !!number.trim() && !!date && !saveM.isPending;

  const submit = () => {
    if (!canSave) return;
    setError(null);
    saveM.mutate(
      { number, date: date! },
      {
        onSuccess: () => { onClose(); onSaved(); },
        onError: (e) => setError(getApiErrorMessage(e, t('letters.actionError'))),
      },
    );
  };

  return (
    <>
      <ModalCard
        visible={visible}
        title={t('letters.fieldBasisDecree')}
        confirmLabel={t('common.save')}
        disabled={!canSave}
        busy={saveM.isPending}
        onClose={onClose}
        onSubmit={submit}
        testID="basis-decree-submit"
      >
        <Text style={styles.label}>{t('letters.basisDecreeNumber')}</Text>
        <TextInput
          style={styles.input}
          value={number}
          onChangeText={setNumber}
          placeholder={t('letters.basisDecreeNumberPlaceholder')}
          placeholderTextColor={colors.textMuted}
          testID="basis-decree-number"
        />

        <Text style={styles.label}>{t('letters.basisDecreeDate')}</Text>
        <TouchableOpacity
          style={styles.input}
          activeOpacity={0.8}
          onPress={() => setPickerOpen(true)}
          testID="basis-decree-date"
        >
          <Text style={date ? styles.inputText : styles.inputPlaceholder}>
            {date ? dayjs(date).format('DD.MM.YYYY') : t('letters.placeholderSelectDate')}
          </Text>
        </TouchableOpacity>
        {!!error && <Text style={styles.error} testID="basis-decree-error">{error}</Text>}
      </ModalCard>

      <DatePickerModal
        visible={pickerOpen}
        value={date}
        title={t('letters.basisDecreeDate')}
        onConfirm={setDate}
        onClose={() => setPickerOpen(false)}
      />
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    label: { fontSize: 12, color: c.textMuted, ...ff('700') },
    input: { borderWidth: 1, borderColor: c.fieldBorder, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 12, color: c.text, fontSize: 14, justifyContent: 'center', ...ff('700') },
    inputText: { color: c.text, fontSize: 14, ...ff('700') },
    inputPlaceholder: { color: c.textMuted, fontSize: 14, ...ff('700') },
    error: { fontSize: 12, color: c.error, ...ff('700') },
  });
