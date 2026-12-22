import { useEffect, useMemo, useState } from 'react';
import { View, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { Text, TextInput } from '@/ui/scaled';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { ModalCard } from '@/components/ModalCard';
import { getApiErrorMessage } from '@/api/errors';
import { DateTimePickerModal } from '@/components/DateTimePicker';
import type { Letter } from '@/types';
import { useConfirmRegistration } from '../api/mutations';
import { registeredNumberAvailabilityQuery } from '../api/queries';

// Devonxona "Tasdiqlash" dialog. The letter already has an auto-assigned
// registration number (it sits at pending_registration); the chancellery
// reviews it, may edit the number/date, and confirms. While the number differs
// from the auto value we live-check availability in the branch so the devonxona
// never confirms a duplicate. An empty number keeps the auto-assigned value.
export function ConfirmRegistrationModal({
  letter, visible, onClose, onConfirmed,
}: {
  letter: Letter;
  visible: boolean;
  onClose: () => void;
  onConfirmed: () => void;
}) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const confirmM = useConfirmRegistration(letter.id);

  const initialNumber = letter.registered_number ?? '';
  const [numberValue, setNumberValue] = useState(initialNumber);
  const [dateIso, setDateIso] = useState<string>(letter.registered_date ?? dayjs().toISOString());
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  // Server xatosi oyna ICHIDA (toast RN Modal ostida ko'rinmasdi).
  const [error, setError] = useState<string | null>(null);

  // Re-seed the fields each time the sheet opens (the letter may have changed).
  useEffect(() => {
    if (visible) {
      setError(null);
      setNumberValue(letter.registered_number ?? '');
      setDateIso(letter.registered_date ?? dayjs().toISOString());
    }
  }, [visible, letter.registered_number, letter.registered_date]);

  // Debounce the number before hitting the availability endpoint.
  const [debounced, setDebounced] = useState(numberValue);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(numberValue), 400);
    return () => clearTimeout(id);
  }, [numberValue]);

  // Only check when the value actually changed from the auto-assigned one — the
  // letter already "owns" its own number, so re-checking the initial value would
  // needlessly report it as taken (exclude_id also guards this server-side).
  const checkEnabled = visible && debounced.trim() !== '' && debounced.trim() !== initialNumber.trim();
  const { data: availability, isFetching: checking } = useQuery(
    registeredNumberAvailabilityQuery(letter.organization_branch_id, debounced.trim(), letter.id, checkEnabled),
  );

  const taken = checkEnabled && !checking && availability?.available === false;
  const canConfirm = !confirmM.isPending && !checking && !taken;

  const availabilityLabel = useMemo(() => {
    if (!checkEnabled) return null;
    if (checking) return { text: t('letters.numberChecking'), color: colors.textMuted };
    if (availability?.available === false) return { text: t('letters.numberTaken'), color: colors.error };
    if (availability?.available === true) return { text: t('letters.numberFree'), color: colors.success };
    return null;
  }, [checkEnabled, checking, availability, t, colors]);

  const onSubmit = () => {
    setError(null);
    confirmM.mutate(
      {
        registered_number: numberValue.trim() || null,
        registered_date: dayjs(dateIso).format('YYYY-MM-DD'),
      },
      {
        onSuccess: () => {
          onConfirmed();
          onClose();
        },
        onError: (e) => setError(getApiErrorMessage(e, t('letters.actionError'))),
      },
    );
  };

  return (
    <>
      <ModalCard
        visible={visible}
        title={t('letters.confirmRegistrationTitle')}
        hint={t('letters.confirmRegistrationHint')}
        confirmLabel={t('letters.confirmRegistrationSubmit')}
        disabled={!canConfirm}
        busy={confirmM.isPending}
        onClose={onClose}
        onSubmit={onSubmit}
      >
        <Text style={styles.fieldLabel}>{t('letters.confirmRegistrationNumberLabel')}</Text>
        <View style={styles.numberRow}>
          <TextInput
            style={[styles.modalInput, styles.numberInput]}
            value={numberValue}
            onChangeText={setNumberValue}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
          />
          {availabilityLabel && (
            <View style={styles.availPill}>
              {checking && <ActivityIndicator size="small" color={colors.textMuted} />}
              <Text style={[styles.availText, { color: availabilityLabel.color }]}>{availabilityLabel.text}</Text>
            </View>
          )}
        </View>

        <Text style={styles.fieldLabel}>{t('letters.confirmRegistrationDateLabel')}</Text>
        <TouchableOpacity style={styles.dateField} onPress={() => setDatePickerOpen(true)} activeOpacity={0.7}>
          <Text style={styles.dateText}>{dayjs(dateIso).format('DD.MM.YYYY')}</Text>
        </TouchableOpacity>
        {!!error && <Text style={styles.error} testID="confirm-registration-error">{error}</Text>}
      </ModalCard>

      {/* Sana tanlagich — ModalCard ning YONIDA (ilgari Modal ICHIDA edi;
          ichma-ich Modal Androidда beqaror). */}
      <DateTimePickerModal
        visible={datePickerOpen}
        value={dateIso}
        title={t('letters.confirmRegistrationDateLabel')}
        onConfirm={(iso) => { setDateIso(iso); setDatePickerOpen(false); }}
        onClose={() => setDatePickerOpen(false)}
      />
    </>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    fieldLabel: { fontSize: 12, ...ff('800'), color: c.textSecondary, marginBottom: 6 },
    numberRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    modalInput: {
      backgroundColor: c.field, borderWidth: 1, borderColor: c.fieldBorder, borderRadius: 18,
      paddingHorizontal: 12, paddingVertical: 12, fontSize: 15, color: c.text, minHeight: 48, ...ff('700') },
    numberInput: { flex: 1 },
    availPill: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    availText: { fontSize: 13, ...ff('800') },
    dateField: {
      backgroundColor: c.field, borderWidth: 1, borderColor: c.fieldBorder, borderRadius: 18,
      paddingHorizontal: 12, paddingVertical: 14, marginBottom: 18,
    },
    dateText: { fontSize: 15, color: c.text, ...ff('700') },
    error: { fontSize: 12, color: c.error, marginTop: -8, ...ff('700') },
  });
