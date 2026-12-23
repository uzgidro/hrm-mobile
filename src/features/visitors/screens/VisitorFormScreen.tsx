import { useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Image } from 'react-native';
import { Text } from '@/ui/scaled';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { pill, glass } from '@/theme/tokens';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FormInput } from '@/components/FormInput';
import { Icon } from '@/components/Icon';
import { Screen } from '@/components/Screen';
import { LoadingView } from '@/components/StateViews';
import { DateTimePickerModal } from '@/components/DateTimePicker';
import { useBreakpoint } from '@/utils/responsive';
import { getApiErrorMessage, toApiError } from '@/api/errors';
import { EmployeeAvatar } from '@/components/EmployeeAvatar';
import { IconButton } from '@/ui/IconButton';
import type { Visitor } from '@/types';
import { SavedGuestCard } from '../components/SavedGuestCard';
import { getVisitor } from '../api/queries';
import {
  useCreateVisitor,
  useUpdateVisitor,
  validateVisitorPhoto,
  type VisitorPayload,
} from '../api/mutations';
import { PickerModal } from '@/components/PickerModal';
import type { EmployeeOptionRow } from '@/utils/employees';
import { useEmployeeOptionsPicker } from '@/lib/useInfinitePicker';
import { toast } from '@/lib/toast';
import { useActiveBranchId } from '@/lib/useActiveBranch';
import { ensureMediaLibraryAccess } from '@/lib/mediaLibraryAccess';
import { Segmented } from '@/ui/Segmented';

/** One person waiting to be saved with the others (create mode). */
interface GuestDraft {
  key: string;
  mode: 'external' | 'employee';
  employee: EmployeeOptionRow | null;
  legalName: string;
  orgName: string;
  jobPosition: string;
  telegram: string;
  phone: string;
  photoBase64: string;
  photoPreview: string;
  /** Why the last save refused this person. */
  error: string;
}

/** People registered in one go, the same limit as on the web. */
const MAX_GUESTS = 10;
let draftSeq = 0;

export default function MehmonFormScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const isEdit = !!id;
  const visitorId = Number(id);
  const activeBranchId = useActiveBranchId();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const createMut = useCreateVisitor();
  const updateMut = useUpdateVisitor(visitorId);
  const bp = useBreakpoint();
  const twoCol = bp.isTablet;

  const [legalName, setLegalName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [jobPosition, setJobPosition] = useState('');
  const [telegram, setTelegram] = useState('');
  const [phone, setPhone] = useState('');
  // `null` = no bound on the server ("cheklanmagan"). Create mode starts with
  // today / +1 day; EDIT mode seeds exactly what the server has, so a guest
  // whose window is open-ended is not silently given a one-day window the
  // moment someone edits their phone number (the old defaults overwrote null).
  const [validFrom, setValidFrom] = useState<string | null>(isEdit ? null : dayjs().toISOString());
  const [validUntil, setValidUntil] = useState<string | null>(isEdit ? null : dayjs().add(1, 'day').toISOString());
  const [picker, setPicker] = useState<null | 'from' | 'until'>(null);
  // Web AddGuestDrawer parity: a guest may be a SYSTEM EMPLOYEE from another
  // branch — pick them from the organisation-wide options list; name / org /
  // position / photo are copied (the server copies the photo from the
  // employee record via `source_employee_id`). Create mode only.
  const [mode, setMode] = useState<'external' | 'employee'>('external');
  const [sourceEmployee, setSourceEmployee] = useState<EmployeeOptionRow | null>(null);
  const [empPickerOpen, setEmpPickerOpen] = useState(false);
  const [empSearch, setEmpSearch] = useState('');
  // Butun tashkilot bo'yicha, sahifalab (ilgari faqat birinchi 100 ta ko'rinardi).
  const empPicker = useEmployeeOptionsPicker(empSearch, { enabled: !isEdit && mode === 'employee' });
  const empOptions = empPicker.rows;
  const pickSourceEmployee = (id: number) => {
    const emp = empOptions.find((e) => e.id === id);
    setEmpPickerOpen(false);
    if (!emp) return;
    setSourceEmployee(emp);
    setLegalName(emp.legal_name ?? '');
    setOrgName(emp.organization_name ?? '');
    setJobPosition(emp.job_position_name ?? '');
    setPhotoBase64('');
    setPhotoPreview(emp.photo_path ?? '');
    setError('');
  };
  const [photoBase64, setPhotoBase64] = useState('');   // new picked photo (data URI) to upload
  const [photoPreview, setPhotoPreview] = useState('');  // uri shown in the avatar
  const [existingPhoto, setExistingPhoto] = useState(''); // current server photo (edit)
  const [photoChecking, setPhotoChecking] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [hydrating, setHydrating] = useState(isEdit);
  // Several guests for one visit (2026-12-23, web v2 parity): the form holds the
  // person being typed in, `others` the ones added before. Each is posted on
  // their own, so each gets a QR code, and one refusal does not lose the rest.
  const [others, setOthers] = useState<GuestDraft[]>([]);
  const [saved, setSaved] = useState<Visitor[]>([]);
  const [formKey, setFormKey] = useState(() => `g${++draftSeq}`);
  const [finished, setFinished] = useState(false);
  const total = others.length + saved.length + 1;

  useEffect(() => {
    if (!isEdit) return;
    (async () => {
      try {
        const data = await getVisitor(visitorId);
        setLegalName(data.legal_name ?? '');
        setOrgName(data.organization_name ?? '');
        setJobPosition(data.job_position ?? '');
        setTelegram(data.telegram_username ?? '');
        setPhone(data.phone_number ?? '');
        setValidFrom(data.valid_from ?? null);
        setValidUntil(data.valid_until ?? null);
        if (data.photo_path) { setPhotoPreview(data.photo_path); setExistingPhoto(data.photo_path); }
      } catch {} finally {
        setHydrating(false);
      }
    })();
  }, [isEdit, visitorId]);

  const pickPhoto = async () => {
    if (!(await ensureMediaLibraryAccess())) { toast.error(t('visitors.photoPermMessage')); return; }
    const res = await ImagePicker.launchImageLibraryAsync({ allowsEditing: true, aspect: [1, 1], quality: 0.6, base64: true });
    if (res.canceled || !res.assets?.[0]?.base64) return;
    const asset = res.assets[0];
    setPhotoPreview(asset.uri);
    setPhotoBase64(`data:image/png;base64,${asset.base64}`);
    // Terminal face-check (best-effort) — mirrors the web guest form.
    setPhotoChecking(true);
    try {
      const { accepted, message } = await validateVisitorPhoto(asset.base64!);
      if (!accepted) {
        toast.error(message || t('visitors.photoRejectedMessage'));
        setPhotoBase64('');
        setPhotoPreview(existingPhoto);
      }
    } catch {} finally {
      setPhotoChecking(false);
    }
  };

  const currentDraft = (): GuestDraft => ({
    key: formKey, mode, employee: sourceEmployee, legalName, orgName, jobPosition, telegram, phone, photoBase64, photoPreview, error: '',
  });

  const loadDraft = (d: GuestDraft) => {
    setFormKey(d.key);
    setMode(d.mode);
    setSourceEmployee(d.employee);
    setLegalName(d.legalName);
    setOrgName(d.orgName);
    setJobPosition(d.jobPosition);
    setTelegram(d.telegram);
    setPhone(d.phone);
    setPhotoBase64(d.photoBase64);
    setPhotoPreview(d.photoPreview);
    setEmpSearch('');
    setError(d.error);
  };

  const blankDraft = (next: GuestDraft['mode'], org = ''): GuestDraft => ({
    key: `g${++draftSeq}`, mode: next, employee: null, legalName: '', orgName: org, jobPosition: '', telegram: '', phone: '',
    photoBase64: '', photoPreview: '', error: '',
  });

  const isBlank = !legalName.trim() && !sourceEmployee && !photoBase64;

  /** The person in the form is complete; says what is missing otherwise. */
  const formValid = (): boolean => {
    if (!isEdit && mode === 'employee' && !sourceEmployee) {
      toast.error(t('visitors.pickEmployeeFirst'));
      return false;
    }
    if (!legalName.trim()) { setError(t('visitors.nameRequired')); return false; }
    return true;
  };

  const switchMode = (next: GuestDraft['mode']) => {
    if (next !== mode) loadDraft({ ...blankDraft(next), key: formKey });
  };

  const addAnother = (next: GuestDraft['mode']) => {
    if (!formValid()) return;
    setOthers((prev) => [...prev, currentDraft()]);
    // People who come together are usually from one organisation.
    loadDraft(blankDraft(next, next === 'external' && mode === 'external' ? orgName : ''));
  };

  /** Tap on a person in the list: they go back into the form, the typed one takes their place. */
  const editOther = (d: GuestDraft) => {
    if (!isBlank && !formValid()) return;
    setOthers((prev) => (isBlank ? prev.filter((x) => x.key !== d.key) : prev.map((x) => (x.key === d.key ? currentDraft() : x))));
    loadDraft(d);
  };

  const datesValid = (): boolean => {
    if (validFrom && validUntil && dayjs(validFrom).isAfter(dayjs(validUntil))) {
      toast.error(t('visitors.untilBeforeFrom'));
      return false;
    }
    return true;
  };

  const payloadOf = (d: GuestDraft): VisitorPayload => {
    const payload: VisitorPayload = {
      legal_name: d.legalName.trim(),
      organization_name: d.orgName.trim(),
      job_position: d.jobPosition.trim(),
      telegram_username: d.telegram.trim().replace(/^@/, ''),
      phone_number: d.phone.trim(),
    };
    // Only bounds the user actually has are sent; an open-ended field stays
    // open-ended on the server (the PATCH omits the key).
    if (validFrom) payload.valid_from = validFrom;
    if (validUntil) payload.valid_until = validUntil;
    if (!isEdit && activeBranchId) payload.organization_branch_id = activeBranchId;
    if (!isEdit && d.mode === 'employee' && d.employee) payload.source_employee_id = d.employee.id;
    if (d.photoBase64) payload.photo_base64 = d.photoBase64; // only send when a new photo is picked
    return payload;
  };

  const saveEdit = async () => {
    if (!formValid() || !datesValid()) return;
    setLoading(true);
    try {
      await updateMut.mutateAsync(payloadOf(currentDraft()));
      router.back();
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('errors.saveFailed')));
    } finally {
      setLoading(false);
    }
  };

  const saveNew = async () => {
    // An untouched form under a filled list is «add another» left unused.
    const skipForm = isBlank && others.length > 0;
    if ((!skipForm && !formValid()) || !datesValid()) return;
    const queue = skipForm ? others : [...others, currentDraft()];
    setLoading(true);
    const done: Visitor[] = [];
    const failed: GuestDraft[] = [];
    let lost = false;
    for (const d of queue) {
      // After a dead connection the rest would only wait for the same timeout.
      if (lost) { failed.push(d); continue; }
      try {
        done.push(await createMut.mutateAsync(payloadOf(d)));
      } catch (e) {
        // No answer at all: the server may still have saved this guest.
        lost = toApiError(e).status == null;
        failed.push({ ...d, error: lost ? t('visitors.saveNoAnswer') : getApiErrorMessage(e, t('errors.saveFailed')) });
      }
    }
    setLoading(false);
    const all = [...saved, ...done];
    setSaved(all);
    if (failed.length) {
      setOthers(failed.slice(1));
      loadDraft(failed[0]);
      toast.error(failed[0].error || t('errors.saveFailed'));
    } else if (all.length === 1) {
      // One guest: their card, where the QR is shown immediately.
      router.replace({ pathname: '/mehmon-detail', params: { id: String(all[0].id) } });
    } else {
      setOthers([]);
      setFinished(true);
    }
  };

  const save = isEdit ? saveEdit : saveNew;

  if (finished) {
    return (
      <Screen edges={['top']} maxWidth={600}>
        <ScreenHeader title={t('visitors.createdTitle', { count: saved.length })} />
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text style={styles.listHint}>{t('visitors.createdHint')}</Text>
          {saved.map((v) => <SavedGuestCard key={v.id} visitor={v} />)}
          <TouchableOpacity testID="visitors-done" style={styles.saveBtn} onPress={() => router.back()} activeOpacity={0.85}>
            <Text style={styles.saveText}>{t('common.close')}</Text>
          </TouchableOpacity>
          <View style={{ height: 24 }} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen edges={['top']} maxWidth={600}>
      <ScreenHeader title={isEdit ? t('visitors.editTitle') : t('visitors.createTitle')} />
      {hydrating ? (
        <LoadingView />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {saved.map((v) => <SavedGuestCard key={v.id} visitor={v} />)}
          {others.map((d, i) => (
            <View key={d.key} style={[styles.otherRow, !!d.error && { borderColor: colors.error }]}>
              <TouchableOpacity
                testID={`visitor-other-${i}`}
                style={styles.otherMain}
                onPress={() => editOther(d)}
                disabled={loading || photoChecking}
                activeOpacity={0.8}
                accessibilityRole="button"
              >
                <EmployeeAvatar emp={{ legal_name: d.legalName, photo_path: d.photoPreview || undefined }} size={38} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.empPickText} numberOfLines={1}>{d.legalName}</Text>
                  <Text style={[styles.otherSub, !!d.error && { color: colors.error }]} numberOfLines={3}>
                    {d.error || t(d.mode === 'employee' ? 'visitors.modeEmployee' : 'visitors.modeExternal')}
                  </Text>
                </View>
              </TouchableOpacity>
              <IconButton
                icon="trash"
                accessibilityLabel={t('visitors.guestRemove')}
                disabled={loading}
                onPress={() => setOthers((prev) => prev.filter((x) => x.key !== d.key))}
              />
            </View>
          ))}
          {!isEdit && (
            <View style={styles.modeRow}>
              <Segmented<'external' | 'employee'>
                testID="visitor-mode"
                options={[
                  { value: 'external', label: t('visitors.modeExternal') },
                  { value: 'employee', label: t('visitors.modeEmployee') },
                ]}
                value={mode}
                onChange={switchMode}
              />
            </View>
          )}
          {!isEdit && mode === 'employee' && (
            <TouchableOpacity style={styles.empPick} onPress={() => setEmpPickerOpen(true)} activeOpacity={0.8}>
              <Icon name="users" size={18} color={colors.brandStrong} />
              <Text style={[styles.empPickText, !sourceEmployee && { color: colors.textMuted }]} numberOfLines={1} grow>
                {sourceEmployee?.legal_name || t('visitors.pickEmployee')}
              </Text>
              <Icon name="chevronRight" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          )}
          {/* Rasm */}
          <View style={styles.photoRow}>
            <TouchableOpacity style={styles.photoCircle} onPress={pickPhoto} activeOpacity={0.8}>
              {photoPreview ? (
                <Image source={{ uri: photoPreview }} style={styles.photoImg} />
              ) : (
                <Icon name="user" size={34} color={colors.textMuted} />
              )}
              {photoChecking && (
                <View style={styles.photoLoading}><ActivityIndicator color={colors.onPrimary} /></View>
              )}
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <TouchableOpacity style={styles.photoBtn} onPress={pickPhoto} activeOpacity={0.8}>
                <Icon name="edit" size={15} color={colors.text} />
                <Text style={styles.photoBtnText}>{photoPreview ? t('visitors.photoReplace') : t('visitors.photoUpload')}</Text>
              </TouchableOpacity>
              <Text style={styles.photoHint}>{t('visitors.photoHint')}</Text>
            </View>
          </View>

          <FormInput label={t('visitors.labelName')} value={legalName} onChangeText={(text) => { setLegalName(text); setError(''); }} placeholder={t('visitors.placeholderName')} required error={error} />
          <FormInput label={t('visitors.labelOrg')} value={orgName} onChangeText={setOrgName} placeholder={t('visitors.placeholderOrg')} />
          <FormInput label={t('visitors.labelPosition')} value={jobPosition} onChangeText={setJobPosition} placeholder={t('visitors.placeholderPosition')} />

          {/* telegram + phone: both short single-line fields, adjacent — pair
              into a 2-column row on tablet (Task 21); stack full-width on phone. */}
          <View testID="visitor-telegram-phone-row" style={twoCol ? styles.fieldRow : undefined}>
            <View testID="visitor-field-telegram" style={twoCol ? styles.fieldHalf : undefined}>
              <FormInput label={t('visitors.labelTelegram')} value={telegram} onChangeText={setTelegram} placeholder={t('visitors.placeholderTelegram')} />
            </View>
            <View testID="visitor-field-phone" style={twoCol ? styles.fieldHalf : undefined}>
              <FormInput label={t('visitors.labelPhone')} value={phone} onChangeText={setPhone} placeholder={t('visitors.placeholderPhone')} keyboardType="phone-pad" />
            </View>
          </View>

          {!isEdit && (
            <View style={styles.addBlock}>
              <View style={styles.fieldRow}>
                {(['external', 'employee'] as const).map((m) => (
                  <TouchableOpacity
                    key={m}
                    testID={`visitor-add-${m}`}
                    style={[styles.addBtn, (loading || photoChecking || total >= MAX_GUESTS) && { opacity: 0.5 }]}
                    disabled={loading || photoChecking || total >= MAX_GUESTS}
                    onPress={() => addAnother(m)}
                    activeOpacity={0.8}
                  >
                    <Icon name="plus" size={16} color={colors.brandStrong} />
                    <Text style={styles.addBtnText}>{t(m === 'employee' ? 'visitors.addEmployee' : 'visitors.addExternal')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={styles.hint}>
                {total >= MAX_GUESTS ? t('visitors.addLimit', { count: MAX_GUESTS }) : t('visitors.addHint')}
              </Text>
            </View>
          )}

          <Text style={styles.dateGroupLabel}>{t('visitors.dateGroupLabel')}</Text>
          {/* validFrom/validUntil: pre-existing intentional 2-up row (predates
              the tablet adaptive work) — left unconditional on both devices. */}
          <View testID="visitor-date-row" style={styles.dateRow}>
            <TouchableOpacity style={styles.dateField} onPress={() => setPicker('from')} activeOpacity={0.7}>
              <Text style={styles.dateLabel}>{t('visitors.dateFrom')}</Text>
              <View style={styles.dateValueRow}>
                <Icon name="calendar" size={15} color={colors.brandStrong} />
                <Text style={styles.dateValue}>{validFrom ? dayjs(validFrom).format('DD.MM.YYYY') : t('visitors.dateUnbounded')}</Text>
              </View>
              {!!validFrom && (
                <View style={styles.dateValueRow}>
                  <Icon name="clock" size={15} color={colors.textSecondary} />
                  <Text style={styles.dateTime}>{dayjs(validFrom).format('HH:mm')}</Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity style={styles.dateField} onPress={() => setPicker('until')} activeOpacity={0.7}>
              <Text style={styles.dateLabel}>{t('visitors.dateUntil')}</Text>
              <View style={styles.dateValueRow}>
                <Icon name="calendar" size={15} color={colors.brandStrong} />
                <Text style={styles.dateValue}>{validUntil ? dayjs(validUntil).format('DD.MM.YYYY') : t('visitors.dateUnbounded')}</Text>
              </View>
              {!!validUntil && (
                <View style={styles.dateValueRow}>
                  <Icon name="clock" size={15} color={colors.textSecondary} />
                  <Text style={styles.dateTime}>{dayjs(validUntil).format('HH:mm')}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.hint}>{t('visitors.dateHint')}</Text>

          <TouchableOpacity style={[styles.saveBtn, loading && { opacity: 0.6 }]} onPress={save} disabled={loading} activeOpacity={0.85}>
            {loading ? <ActivityIndicator color={colors.onPrimary} /> : (
              <>
                <Icon name="check" size={18} color={colors.onPrimary} />
                <Text style={styles.saveText}>
                  {others.length ? t('visitors.saveN', { count: others.length + (isBlank ? 0 : 1) }) : t('common.save')}
                </Text>
              </>
            )}
          </TouchableOpacity>
          <View style={{ height: 24 }} />
        </ScrollView>
      )}

      <PickerModal
        visible={empPickerOpen}
        title={t('visitors.modeEmployee')}
        options={empOptions.filter((e) => !others.some((o) => o.employee?.id === e.id)).map((e) => ({
          value: e.id,
          label: e.legal_name ?? '',
          subLabel: [e.job_position_name, e.organization_name].filter(Boolean).join(' · '),
          photo: e.photo_path,
        }))}
        loading={empPicker.loading}
        loadingMore={empPicker.loadingMore}
        onEndReached={empPicker.onEndReached}
        onSearchChange={setEmpSearch}
        selected={sourceEmployee?.id ?? null}
        onSelect={pickSourceEmployee}
        onClose={() => setEmpPickerOpen(false)}
      />
      <DateTimePickerModal
        visible={picker === 'from'}
        value={validFrom}
        title={t('visitors.fromPickerTitle')}
        onConfirm={(iso) => setValidFrom(iso)}
        onClose={() => setPicker(null)}
      />
      <DateTimePickerModal
        visible={picker === 'until'}
        value={validUntil}
        title={t('visitors.untilPickerTitle')}
        onConfirm={(iso) => setValidUntil(iso)}
        onClose={() => setPicker(null)}
      />
    </Screen>
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    modeRow: { marginBottom: 12 },
    empPick: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 24, ...glass(c, { soft: true }), marginBottom: 12 },
    empPickText: { flex: 1, fontSize: 14, ...ff('700'), color: c.text },
    otherRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10, borderRadius: 24, ...glass(c, { soft: true }), marginBottom: 10 },
    otherMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    otherSub: { fontSize: 12, color: c.textSecondary, ...ff('700'), marginTop: 2 },
    listHint: { fontSize: 13, color: c.textSecondary, ...ff('700'), marginBottom: 12 },
    addBlock: { marginBottom: 16, marginTop: 2 },
    addBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, ...pill(c), borderRadius: 22, paddingHorizontal: 10, paddingVertical: 11 },
    addBtnText: { fontSize: 13, ...ff('800'), color: c.text, flexShrink: 1 },
    content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },

    photoRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 18 },
    photoCircle: { width: 80, height: 80, borderRadius: 40, ...glass(c, { soft: true }), alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    photoImg: { width: 80, height: 80, borderRadius: 40 },
    photoLoading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
    photoBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', ...pill(c), borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9 },
    photoBtnText: { fontSize: 13, ...ff('800'), color: c.text },
    photoHint: { fontSize: 11, color: c.textMuted, marginTop: 8, ...ff('700') },

    dateGroupLabel: { fontSize: 13, color: c.textSecondary, ...ff('700'), marginBottom: 8, marginTop: 2 },
    dateRow: { flexDirection: 'row', gap: 12 },

    // Task 21: 2-column pairing for short fields on tablet (bp.isTablet).
    fieldRow: { flexDirection: 'row', gap: 12 },
    fieldHalf: { flex: 1 },
    dateField: { flex: 1, backgroundColor: c.field, borderWidth: 1, borderColor: c.fieldBorder, borderRadius: 18, padding: 12 },
    dateLabel: { fontSize: 11, color: c.textMuted, marginBottom: 6, ...ff('700') },
    dateValueRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
    dateValue: { fontSize: 14, color: c.text, ...ff('700') },
    dateTime: { fontSize: 14, color: c.textSecondary, ...ff('700') },
    hint: { fontSize: 11, color: c.textMuted, marginTop: 8, ...ff('700') },

    saveBtn: { flexDirection: 'row', gap: 8, backgroundColor: c.primary, borderRadius: 26, paddingVertical: 15, alignItems: 'center', justifyContent: 'center', marginTop: 22 },
    saveText: { color: c.onPrimary, fontSize: 16, ...ff('800') },
  });
