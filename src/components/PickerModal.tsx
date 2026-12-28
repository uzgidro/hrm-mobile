import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  StyleSheet,
    FlatList,
  TouchableOpacity,
  ActivityIndicator,
  type ImageStyle,
} from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { Text } from '@/ui/scaled';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme, useThemedStyles } from '../theme/ThemeProvider';
import type { ThemeColors } from '../theme/palettes';
import { ff } from '@/theme/typography';
import { pill, sheetSurface } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { GroundContext } from '@/ui/cardContext';
import { IconButton } from '@/ui/IconButton';
import { SearchField } from '@/ui/SearchField';
import { Icon } from './Icon';
import { useBreakpoint } from '../utils/responsive';
import { KeyboardAvoider } from './KeyboardAvoider';
import { useDebouncedValue } from '../lib/useDebouncedValue';
import { useThumbFallback } from '../lib/useThumbFallback';
import { foldText } from '@/utils/searchFold';
import { trackChoice } from '@/services/actionLog/events';

export interface PickerOption {
  value: number;
  label: string;
  subLabel?: string;
  photo?: string | null;
  /** Kichik nusxa (`photo_thumb_path`) — bo'lsa shu yuklanadi, xatoda `photo` ga qaytadi. */
  photoThumb?: string | null;
}

// expo-image (xotira+disk keshi) + kichik nusxa: 50 qatorlik sahifa ~1.35 MB → ~80 KB.
// Ikkala surat ham ochilmasa — bosh harf (bo'sh kulrang doira emas).
function PickerPhoto({ thumb, full, style, fallback }: {
  thumb?: string | null; full?: string | null; style: ImageStyle; fallback: React.ReactElement;
}) {
  const { uri, key, onError } = useThumbFallback(thumb, full);
  return uri ? <Image key={key} testID="picker-photo" source={{ uri }} onError={onError} style={style} cachePolicy="memory-disk" /> : fallback;
}

interface Props {
  visible: boolean;
  title: string;
  options: PickerOption[];
  loading?: boolean;
  multiple?: boolean;
  selected: number | number[] | null;
  onClose: () => void;
  onSelect: (value: number) => void; // single-select: fires then closes
  onToggle?: (value: number) => void; // multi-select: fires, stays open
  /** Values that render selected but cannot be toggled off — used where the
   *  server refuses the change (e.g. a coordinator who already agreed: the
   *  letter save would fail with `agreement_locked`). Shown dimmed with a lock
   *  icon so the row explains itself instead of silently ignoring taps. */
  disabledValues?: number[];
  /** SERVER search: when given, the box no longer filters `options` locally
   *  — the caller receives the text (already debounced here) and re-queries
   *  the API with it. Used for organisation-wide employee pickers, which used
   *  to download every page (15 × 100 rows) just to filter in JS. */
  onSearchChange?: (query: string) => void;
  /** Server sahifalash: ro'yxat oxiriga yetganda keyingi sahifa (ilgari faqat 1-sahifa —
   *  30/100 ta — ko'rinib, qolgani «kesilib» qolardi; 2026-10-06). `useInfinitePicker` beradi. */
  onEndReached?: () => void;
  /** Keyingi sahifa yuklanmoqda — ro'yxat ostida spinner. */
  loadingMore?: boolean;
  /** Bosh harfli avatar (odamlar ro'yxati). Soat / daqiqa / holat kabi ro'yxatlarda
   *  `false` — aks holda har qatorda ma'nosiz «0», «1» doirasi chiziladi. */
  avatars?: boolean;
  /** Adds what was typed when no option carries that name (an extendable list). The caller closes
   *  the picker on success; on failure it passes the reason back in `createError`. */
  onCreate?: (text: string) => void;
  creating?: boolean;
  createLabel?: (text: string) => string;
  createError?: string | null;
  /** The list could not be loaded: says so (with a retry) instead of «not found». */
  error?: boolean;
  onRetry?: () => void;
}

export function PickerModal({
  visible, title, options, loading, multiple, selected, onClose, onSelect, onToggle,
  disabledValues, onSearchChange, avatars = true, onEndReached, loadingMore, onCreate, creating, createLabel, createError, error, onRetry,
}: Props) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { t } = useTranslation();
  const bp = useBreakpoint();
  const insets = useSafeAreaInsets();
  const [search, setSearch] = useState('');
  const debounced = useDebouncedValue(search);
  useEffect(() => {
    onSearchChange?.(debounced.trim());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const filtered = useMemo(() => {
    if (onSearchChange) return options; // server already filtered
    const q = foldText(search.trim());
    if (!q) return options;
    return options.filter(
      (o) => foldText(o.label).includes(q) || foldText((o.subLabel ?? '')).includes(q)
    );
  }, [options, search, onSearchChange]);

  // Folded: a Cyrillic or apostrophe variant of an existing name does not offer a twin.
  const typed = search.trim();
  const canCreate = !!onCreate && !loading && !!typed && !options.some((o) => foldText(o.label) === foldText(typed));

  const createRow = canCreate ? (
    <TouchableOpacity testID="picker-create" accessibilityRole="button" style={styles.createRow} disabled={creating} onPress={() => onCreate?.(typed)} activeOpacity={0.8}>
      {creating ? <ActivityIndicator size="small" color={colors.brandStrong} /> : <Icon name="plus" size={18} color={colors.brandStrong} />}
      <Text style={styles.createText} numberOfLines={2}>{createLabel ? createLabel(typed) : typed}</Text>
    </TouchableOpacity>
  ) : null;

  const isSelected = (v: number) =>
    multiple ? Array.isArray(selected) && selected.includes(v) : selected === v;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      {/* Qidiruv maydoni SHU OYNA ICHIDA — klaviatura ochilganda ro'yxatni
          ham, ko'p tanlovdagi "Tayyor" tugmasini ham to'sib qo'yardi
          (Modal ota-ekrandagi KeyboardAvoidingView ni MEROS OLMAYDI).
          Pastki xavfsiz zona ham shu yerda qo'shiladi: Android edge-to-edge
          da oxirgi qator navigatsiya paneli ostida qolib ketardi. */}
      <KeyboardAvoider style={[styles.overlay, bp.isTablet && styles.overlayCentered]}>
        <View
          style={[
            styles.sheet,
            bp.isTablet && styles.sheetTablet,
            !bp.isTablet && { marginBottom: Math.max(8, insets.bottom - 14) },
          ]}
        >
          <View style={styles.header}>
            <GroundContext.Provider value="sheet">
              <IconButton icon="close" onPress={onClose} accessibilityLabel={t('common.close')} />
            </GroundContext.Provider>
            <Text style={styles.title} numberOfLines={2}>{title}</Text>
            <View style={styles.corner} />
          </View>

          <View style={styles.searchWrap}>
            <SearchField placeholder={t('common.search')} value={search} onChangeText={setSearch} />
          </View>

          {/* Nothing found: right under the box, the keyboard is open. Otherwise after the matches,
              so that half a name is not added by mistake next to the company it belongs to. */}
          {filtered.length === 0 && createRow}
          {!!createError && <Text testID="picker-create-error" style={styles.createError}>{createError}</Text>}

          {error && !loading && (
            <View testID="picker-error" style={styles.failed}>
              <Text style={styles.createError}>{t('errors.generic')}</Text>
              {onRetry && <Button label={t('common.retry')} variant="soft" size="sm" onPress={onRetry} />}
            </View>
          )}

          {loading ? (
            <ActivityIndicator style={{ marginTop: 36 }} color={colors.primaryLight} />
          ) : (
            <FlatList
              data={filtered}
              keyExtractor={(o) => String(o.value)}
              keyboardShouldPersistTaps="handled"
              testID="picker-list"
              onEndReached={onEndReached}
              onEndReachedThreshold={0.5}
              ListFooterComponent={loadingMore ? <ActivityIndicator style={{ marginVertical: 16 }} color={colors.primaryLight} /> : filtered.length > 0 ? createRow : null}
              initialNumToRender={20}
              windowSize={9}
              renderItem={({ item }) => {
                const sel = isSelected(item.value);
                const locked = !!disabledValues?.includes(item.value);
                return (
                  <TouchableOpacity
                    style={[styles.row, sel && styles.rowActive, locked && styles.rowLocked]}
                    activeOpacity={locked ? 1 : 0.8}
                    disabled={locked}
                    accessibilityState={{ selected: sel, disabled: locked }}
                    onPress={() => {
                      if (locked) return;
                      // Un-ticking is a press of its own; only what gets chosen is a choice.
                      if (!multiple || !sel) trackChoice(title, item.label);
                      if (multiple) onToggle?.(item.value);
                      else onSelect(item.value);
                    }}
                  >
                    {!avatars ? null : (
                      <PickerPhoto
                        thumb={item.photoThumb}
                        full={item.photo}
                        style={styles.photo}
                        fallback={
                          <View style={styles.photoPlaceholder}>
                            <Text style={styles.photoInitial}>{item.label.charAt(0).toUpperCase()}</Text>
                          </View>
                        }
                      />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.label, sel && styles.labelActive]} numberOfLines={3}>{item.label}</Text>
                      {!!item.subLabel && <Text style={styles.subLabel} numberOfLines={2}>{item.subLabel}</Text>}
                    </View>
                    {locked
                      ? <Icon name="lock" size={16} color={colors.textMuted} />
                      : sel && <Icon name="check" size={18} color={colors.brandStrong} />}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                error ? null : <View style={styles.empty}><Text style={styles.emptyText}>{t('common.notFound')}</Text></View>
              }
            />
          )}

          {multiple && (
            // The number chosen is on the button, so nobody has to close the window to check.
            <Button
              label={t('common.done') + (Array.isArray(selected) && selected.length ? ` · ${selected.length}` : '')}
              onPress={onClose}
              full
              style={styles.done}
            />
          )}
        </View>
      </KeyboardAvoider>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: c.overlay, justifyContent: 'flex-end' },
    overlayCentered: { justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
    sheet: { ...sheetSurface(c), borderRadius: 34, margin: 8, maxHeight: '86%', paddingBottom: 14 },
    sheetTablet: { width: '100%', maxWidth: 520, margin: 0, maxHeight: '80%' },
    header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 14, paddingBottom: 8 },
    corner: { width: 44 },
    title: { fontSize: 17, ...ff('800'), color: c.text, flex: 1, textAlign: 'center' },
    searchWrap: { paddingHorizontal: 14, paddingBottom: 8 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, marginHorizontal: 12, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.border },
    rowActive: { backgroundColor: c.primarySoft, borderRadius: 18, borderBottomColor: 'transparent' },
    // Locked rows stay readable but visibly inert (see `disabledValues`).
    rowLocked: { opacity: 0.55 },
    photo: { width: 42, height: 42, borderRadius: 21, backgroundColor: c.skeleton },
    photoPlaceholder: { ...pill(c), width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
    photoInitial: { color: c.brandStrong, ...ff('800'), fontSize: 15 },
    label: { fontSize: 17, ...ff('700'), color: c.text },
    labelActive: { color: c.brandStrong },
    subLabel: { fontSize: 15, color: c.textSecondary, marginTop: 2, ...ff('700') },
    createRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 14, marginVertical: 8, paddingHorizontal: 16, paddingVertical: 12, minHeight: 50, borderRadius: 25, backgroundColor: c.primarySoft },
    createText: { flex: 1, fontSize: 14, color: c.brandStrong, ...ff('800') },
    createError: { marginHorizontal: 18, marginBottom: 10, fontSize: 13, color: c.danger, ...ff('700') },
    failed: { alignItems: 'center', paddingVertical: 8 },
    empty: { alignItems: 'center', paddingTop: 36 },
    emptyText: { color: c.textMuted, fontSize: 14, ...ff('700') },
    done: { marginHorizontal: 14, marginTop: 10 },
  });
