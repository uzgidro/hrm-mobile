import React, { useState } from 'react';
import { View, StyleSheet, TouchableOpacity, Platform, Linking, ScrollView } from 'react-native';
import { Modal } from '@/components/LockAwareModal';
import { Text } from '@/ui/scaled';
import { Image } from 'expo-image';
import { WebView } from 'react-native-webview';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { pill, sheetSurface } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import type { AttendanceEvent, TurnstileLocation } from '@/types';
import { Icon } from '@/components/Icon';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { guardWebViewNavigation } from '@/lib/trustedUrl';
import {
  eventPhotoUrl, eventPlace, isEntryEvent, mapAppUrl, mapViewerUrl,
} from '@/utils/attendanceEvent';

// The viewer page is made for a full screen. In a preview nobody can touch its buttons, and its open credits
// cover half of it: hide the first, fold the second (they stay behind the «i», the licence asks for them).
const QUIET_MAP = `(function(){
  var s=document.createElement('style');
  s.textContent='.maplibregl-ctrl-top-left,.maplibregl-ctrl-top-right,.maplibregl-ctrl-group{display:none!important}';
  document.head.appendChild(s);
  var n=0,timer=setInterval(function(){
    var a=document.querySelector('.maplibregl-ctrl-attrib');
    if(a){a.classList.add('maplibregl-compact');a.classList.remove('maplibregl-compact-show');a.removeAttribute('open');}
    if(++n>20)clearInterval(timer);
  },250);
})();true;`;

// Turniket (keldi-ketdi) hodisasining bitta qatori + tafsilot oynasi.
//
// Avval qatorda FAQAT vaqt va "Kirish/Chiqish" bor edi (foydalanuvchi
// 2026-08-19: "qaysi GESda va rasm va map chiqmaydi"). Backend bularning
// hammasini allaqachon yuboradi — `photo_path` (Face ID surati),
// `turnstile.locations[]` (nom, manzil, koordinata) — faqat mijoz ko'rsatmasdi.
//
// Xarita O'Z tayler serverimizdagi MapLibre ko'ruvchisi (Env.mapViewerUrl)
// WebView ichida: yangi native bog'liqlik QO'SHILMAYDI (react-native-webview
// allaqachon bor), demak OTA bilan chiqadi, store relizi shart emas.
export function AttendanceEventRow({
  event,
  showBorder = true,
  locations,
}: {
  event: AttendanceEvent;
  showBorder?: boolean;
  /** Per-branch location catalog — coords fallback for an older API. */
  locations?: Map<number, TurnstileLocation>;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [open, setOpen] = useState(false);

  const entry = isEntryEvent(event);
  const place = eventPlace(event, locations);
  const photo = eventPhotoUrl(event);
  const time = dayjs(event.happen_time).format('HH:mm');

  return (
    <>
      <TouchableOpacity
        style={[styles.row, showBorder && styles.rowBorder]}
        activeOpacity={0.75}
        onPress={() => setOpen(true)}
        testID={`attendance-event-${event.id}`}
      >
        <Text style={styles.time}>{time}</Text>
        <View style={[styles.dirBadge, { backgroundColor: entry ? colors.successSoft : colors.cardBorder }]}>
          <Icon name={entry ? 'arrowDown' : 'arrowUp'} size={14} color={entry ? colors.success : colors.textSecondary} />
        </View>
        <View style={styles.texts}>
          <Text style={styles.dir}>{entry ? t('timesheet.entryTitle') : t('timesheet.exitTitle')}</Text>
          <Text style={styles.place} numberOfLines={1} grow>
            {place.name ?? t('timesheet.placeUnknown')}
          </Text>
        </View>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.thumb} contentFit="cover" cachePolicy="memory-disk" />
        ) : (
          <View style={[styles.thumb, styles.thumbEmpty]}>
            <Icon name="user" size={16} color={colors.textMuted} />
          </View>
        )}
        <Icon name="chevronRight" size={16} color={colors.textMuted} />
      </TouchableOpacity>

      <AttendanceEventDetailModal event={event} locations={locations} visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Tafsilot oynasidagi shaxs sarlavhasi (jonli lenta: kim o'tgani). */
export interface EventPerson {
  name: string;
  subtitle?: string | null;
  photo?: string | null;
  photoThumb?: string | null;
}

// Hodisa tafsiloti: o'tish surati (turniket kamerasi / telefon), joy, xarita. «Mening tabelim»,
// xodim kalendari va bosh sahifadagi «Jonli tashrif» (2026-10-07) shu oynani ishlatadi.
export function AttendanceEventDetailModal({
  event,
  visible,
  onClose,
  locations,
  person,
  note,
}: {
  event: AttendanceEvent;
  visible: boolean;
  onClose: () => void;
  locations?: Map<number, TurnstileLocation>;
  person?: EventPerson;
  /** Qo'shimcha qator (masalan «Telefon · Uzoqdan: 3.2 km»). */
  note?: string | null;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const entry = isEntryEvent(event);
  const place = eventPlace(event, locations);
  const photo = eventPhotoUrl(event);
  const viewer = mapViewerUrl(place);
  const time = dayjs(event.happen_time).format('HH:mm');
  const openInMaps = () => {
    const url = mapAppUrl(place, Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web');
    if (url) Linking.openURL(url).catch(() => {});
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card} testID="attendance-event-detail">
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>
                {entry ? t('timesheet.entryTitle') : t('timesheet.exitTitle')} · {time}
              </Text>
              <Text style={styles.cardDate}>{dayjs(event.happen_time).format('DD.MM.YYYY')}</Text>
            </View>
            <TouchableOpacity onPress={onClose} hitSlop={10} accessibilityLabel={t('common.close')}>
              <Icon name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.cardBody} showsVerticalScrollIndicator={false}>
            {person && (
              <View style={styles.personRow}>
                <EmployeeAvatar emp={{ legal_name: person.name, photo_path: person.photo, photo_thumb_path: person.photoThumb }} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.personName} numberOfLines={2}>{person.name}</Text>
                  {!!person.subtitle && <Text style={styles.address} numberOfLines={2}>{person.subtitle}</Text>}
                </View>
              </View>
            )}
            {photo ? (
              <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" cachePolicy="memory-disk" />
            ) : (
              <View style={[styles.photo, styles.photoEmpty]}>
                <Text style={styles.mutedText}>{t('timesheet.photoMissing')}</Text>
              </View>
            )}
            {!!note && <Text style={styles.address}>{note}</Text>}

            <View style={styles.placeBlock}>
              <Text style={styles.placeLabel}>{t('timesheet.placeLabel')}</Text>
              <Text style={styles.placeName}>{place.name ?? t('timesheet.placeUnknown')}</Text>
              {!!place.address && <Text style={styles.address}>{place.address}</Text>}
            </View>

            {viewer ? (
              <>
                <View style={styles.mapWrap} pointerEvents="none">
                  <WebView
                    source={{ uri: viewer }}
                    style={styles.map}
                    scrollEnabled={false}
                    javaScriptEnabled
                    injectedJavaScript={QUIET_MAP}
                    domStorageEnabled
                    originWhitelist={['https://*']}
                    onShouldStartLoadWithRequest={guardWebViewNavigation}
                  />
                  {/* Ko'ruvchi markazga belgi qo'ymaydi — belgini o'zimiz chizamiz. */}
                  <View style={styles.pin}>
                    <Icon name="mapPin" size={28} color={colors.error} />
                  </View>
                </View>
                <TouchableOpacity style={styles.mapBtn} onPress={openInMaps} activeOpacity={0.85}>
                  <Icon name="mapPin" size={16} color={colors.primaryLight} />
                  <Text style={styles.mapBtnText}>{t('timesheet.openInMaps')}</Text>
                </TouchableOpacity>
              </>
            ) : (
              <Text style={styles.mutedText}>{t('timesheet.mapMissing')}</Text>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
    rowBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    time: { fontSize: 14, ...ff('800'), color: c.text, width: 46 },
    dirBadge: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    texts: { flex: 1 },
    dir: { fontSize: 13, ...ff('700'), color: c.text },
    place: { fontSize: 12, color: c.textMuted, marginTop: 1, ...ff('700') },
    thumb: { width: 38, height: 38, borderRadius: 19, backgroundColor: c.cardBorder },
    thumbEmpty: { alignItems: 'center', justifyContent: 'center' },

    overlay: { flex: 1, backgroundColor: c.overlay, alignItems: 'center', justifyContent: 'center', padding: 18 },
    card: { width: '100%', maxHeight: '86%', ...sheetSurface(c), borderRadius: 24, overflow: 'hidden' },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.cardBorder },
    cardTitle: { fontSize: 15, ...ff('800'), color: c.text },
    cardDate: { fontSize: 12, color: c.textMuted, marginTop: 2, ...ff('700') },
    cardBody: { padding: 16, gap: 14 },
    photo: { width: '100%', height: 220, borderRadius: 12, backgroundColor: c.cardBorder },
    photoEmpty: { alignItems: 'center', justifyContent: 'center' },
    mutedText: { fontSize: 13, color: c.textMuted, ...ff('700') },
    placeBlock: { gap: 2 },
    placeLabel: { fontSize: 13, color: c.textMuted, ...ff('700') },
    placeName: { fontSize: 15, ...ff('800'), color: c.text },
    address: { fontSize: 12, color: c.textSecondary, lineHeight: 17, ...ff('700') },
    mapWrap: { height: 180, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: c.cardBorder },
    map: { flex: 1 },
    pin: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
    mapBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 11, borderRadius: 26, ...pill(c), },
    mapBtnText: { fontSize: 13, ...ff('700'), color: c.primaryLight },
    personRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    personName: { fontSize: 15, ...ff('800'), color: c.text },
  });
