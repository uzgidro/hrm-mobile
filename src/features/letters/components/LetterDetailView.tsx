import { SafeAreaView } from 'react-native-safe-area-context';
import { useState, type ReactNode } from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, Platform, useWindowDimensions } from 'react-native';
import { Text } from '@/ui/scaled';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/store/authStore';
import { useTheme, useThemedStyles } from '@/theme/ThemeProvider';
import type { ThemeColors } from '@/theme/palettes';
import { ff } from '@/theme/typography';
import { Icon } from '@/components/Icon';
import { LoadingView, ErrorState, EmptyState } from '@/components/StateViews';
import { confirm } from '@/lib/confirm';
import { getApiErrorMessage, toApiError } from '@/api/errors';
import {
  letterStatusMeta, letterTypeLabel, canSignLetter, getSigningTimeline, statusColor,
  getManagementSigners, normalizeLetterType,
} from '@/utils/letterStatus';
import { canRejectLetter } from '@/utils/tripStatus';
import { letterPermissions, canEditLetterDocument, canEditReportDocument } from '@/utils/letterPermissions';
import { onlyOfficeEditorType } from '@/utils/onlyOffice';
import { letterDetailQuery } from '../api/queries';
import { useLetterActions } from '../hooks/useLetterActions';
import {
  useResetReport,
  useSubmitTrip,
  useReturnLetter,
  useReturnReport,
  useCancelTrip,
  useDeleteLetter,
  useExtendTrip,
  useDecideExtension,
} from '../api/mutations';
import { DetailHeader, Section, KV, SignerRow } from './DetailParts';
import { LetterActionBar } from './LetterActionBar';
import { TripMovementsSection } from './TripMovementsSection';
import { TripAttendanceSection } from './TripAttendanceSection';
import { TripVehicleSection } from './TripVehicleSection';
import { AgreementSection } from './AgreementSection';
import { ConfirmRegistrationModal } from './ConfirmRegistrationModal';
import { ReasonModal } from './ReasonModal';
import { BasisDecreeModal } from './BasisDecreeModal';
import { DatePickerModal } from '@/components/DatePicker';
import { toast } from '@/lib/toast';
import { goBackOr } from '@/lib/goBack';
import type { Letter } from '@/types';

// The body of the letter detail — extracted so it can render either as the
// pushed route's content (phone / push-notification deep links, `embedded`
// falsy) or embedded inside the tablet split-view's right pane (`embedded`
// truthy). Embedded mode drops the safe-area root (the split pane already
// sits inside the list screen's own safe area) and hides the header's back
// button (there's nothing to "back" to inside a split pane). Mirrors
// OrderDetailView (T13) 1:1.
export function LetterDetailView({ id, embedded = false }: { id: number; embedded?: boolean }) {
  const { t } = useTranslation();
  const letterId = id;
  const { user } = useAuthStore();
  const employeeId = user?.employee?.id;
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const deleteLetterM = useDeleteLetter(letterId);
  // O'chirilgach yozuv yo'q: uning so'rovi keshdan olib tashlangan
  // (`afterLetterDeleted`) va hali ochiq ekran uni qayta yaratib so'ramasligi
  // kerak (404 → qizil «Topilmadi» toasti, QA 2026-10-05). Oxirgi ma'lumot
  // ekran yopilguncha (yoki split-view ro'yxati boshqasini tanlaguncha) qoladi.
  const deleted = deleteLetterM.isSuccess;
  const { data: letter, isLoading, isError, error, refetch } = useQuery({
    ...letterDetailQuery(letterId),
    enabled: !!letterId && !deleted,
    placeholderData: deleted ? (prev: Letter | undefined) => prev : undefined,
  });
  const { busy, sign, reject, approve } = useLetterActions(letterId, refetch);
  const resetReportM = useResetReport(letterId);
  const submitTripM = useSubmitTrip(letterId);
  const [confirmRegOpen, setConfirmRegOpen] = useState(false);
  // Devonxona / KADR amallari (web LetterDetailModal bilan bir xil).
  const returnLetterM = useReturnLetter(letterId);
  const returnReportM = useReturnReport(letterId);
  const cancelTripM = useCancelTrip(letterId);
  const [reasonModal, setReasonModal] = useState<null | 'return' | 'returnReport' | 'cancelTrip' | 'reject'>(null);
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [reasonText, setReasonText] = useState('');
  // Safarni uzaytirish: KADR yangi qaytish sanasini tanlaydi.
  const extendM = useExtendTrip(letterId);
  const decideExtM = useDecideExtension(letterId);
  const [extendPickerOpen, setExtendPickerOpen] = useState(false);
  // Asos buyruq (guvohnomadagi "Asos:" qatori) — KADR kiritadi/tuzatadi.
  const [basisOpen, setBasisOpen] = useState(false);

  // Embedded (split-view pane): no safe-area root — the outer list screen's
  // Screen/SafeAreaView already owns the insets. Routed (pushed screen): the
  // same top/bottom safe-area root as before. A plain function (not a
  // component defined during render) so children keep their identity/state
  // across re-renders instead of being torn down and remounted.
  const renderRoot = (children: ReactNode) =>
    embedded ? (
      <View style={styles.embeddedRoot}>{children}</View>
    ) : (
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        {children}
      </SafeAreaView>
    );

  // 404/403 — xat o'chirilgan, hali bu o'quvchiga yetib kelmagan (masalan,
  // adresat devonxona ro'yxatidan oldin ochsa) yoki unga ko'rinmaydi. Web v2
  // LetterDetail kabi xom «Xatolik yuz berdi | Letter not found» o'rniga
  // tushunarli bo'sh holat; qayta urinish befoyda, shuning uchun tugmasiz.
  const errStatus = toApiError(error).status;
  if (isError && (errStatus === 404 || errStatus === 403)) {
    return renderRoot(
      <>
        <DetailHeader embedded={embedded} />
        <EmptyState icon="doc" title={t('errors.letter_not_found')} message={t('letters.notFoundHint')} />
      </>,
    );
  }
  // A failed load used to spin forever (`isLoading || !letter`); the error
  // now shows with a retry.
  if (isError || (!isLoading && !letter)) {
    return renderRoot(
      <>
        <DetailHeader embedded={embedded} />
        <ErrorState message={getApiErrorMessage(error, t('errors.refreshFailed'))} onRetry={() => refetch()} />
      </>,
    );
  }
  if (isLoading || !letter) {
    return renderRoot(
      <>
        <DetailHeader embedded={embedded} />
        <LoadingView />
      </>,
    );
  }

  const meta = letterStatusMeta(letter);
  const sc = statusColor(meta.kind, colors);
  const timeline = getSigningTimeline(letter);
  // Sign is a client gate (web-parity); reject is a server flag (a trip signer
  // may reject without being able to sign). The bar shows each independently.
  const canSign = canSignLetter(letter, employeeId);
  const canReject = canRejectLetter(letter);
  const hasDoc = !!letter.generated_document_path;

  // ── Tafsilot maydonlari (web LetterDetailModal parity) ──
  const isTrip = normalizeLetterType(letter.letter_type) === 'business_trip';
  // Safarda muallif = creator_employee (web "Yuboriluvchi (xodim)").
  const authorName =
    letter.creator_employee?.legal_name
    || letter.submitter?.legal_name
    || '';
  const managementNames = getManagementSigners(letter)
    .map((sgn) => sgn.employee?.legal_name)
    .filter(Boolean)
    .join(', ');
  const addresseeName =
    (letter.assigned_signers ?? []).find((sgn) => sgn.signer_type === 'addressee' || sgn.signer_type === 'main')
      ?.employee?.legal_name ?? '';
  const destinationNames = (letter.destination_branches ?? [])
    .map((b) => b?.name)
    .filter(Boolean)
    .join(', ');
  // Viloyat: hujjatga yozilgan TANLOV birinchi manba; eski (tanlovsiz)
  // hujjatlarda filialning viloyatlaridan hosil qilinadi — web bilan bir xil.
  // Web `displayNumber`: safarda AVVAL "Bildirgi raqami" (decree_number).
  const displayNumber = isTrip ? (letter.decree_number || letter.letter_number) : letter.letter_number;
  // Only what the document stores: the nested branch refs carry no regions
  // (`OrganizationBranchRef` = {id, name}), so the old "derive from branches"
  // fallback was always empty.
  const regionNames = (
    letter.destination_regions ?? []
  ).filter(Boolean).join(', ');

  // Barcha ruxsatlar BITTA sof funksiyadan (buyruqlardagi `decreePermissions`
  // bilan bir xil yondashuv). Ilgari shu 11 bayroq shu yerda alohida-alohida
  // hisoblanardi va ularning kompozitsiyasi hech qayerda testlanmagan edi.
  const perms = letterPermissions(letter, user, employeeId);
  const { approveTripKind } = perms;

  const canEditDoc = canEditLetterDocument(letter, user, employeeId);
  const canEditReport = canEditReportDocument(letter, user, employeeId);
  // Phone editors are view-only on the server (Community licence), so the button only
  // promises editing where the full editor runs; the viewer's title reports the real mode.
  const fullEditor = onlyOfficeEditorType(Platform.OS, width) === 'desktop';
  // Xatning istalgan hujjatini OnlyOffice'da ochish. Tahrir so'raladi, ruxsatni
  // baribir SERVER hal qiladi (haqqi bo'lmasa view qaytaradi).
  const openDoc = (kind: 'main' | 'report' | 'guvohnoma' | 'attachment') => {
    const edit = (kind === 'main' && canEditDoc) || (kind === 'report' && canEditReport);
    router.push({ pathname: '/letter-document', params: { id: String(letterId), kind, mode: edit ? 'edit' : 'view' } });
  };

  const closeReason = () => { setReasonModal(null); setReasonText(''); setReasonError(null); };
  const runReason = () => {
    const reason = reasonText.trim();
    // Oyna ochiq qoladi — xato uning ICHIDA (toast RN Modal ostida ko'rinmasdi).
    const onError = (e: unknown) => setReasonError(getApiErrorMessage(e, t('letters.actionError')));
    setReasonError(null);
    const opts = { onSuccess: () => { closeReason(); refetch(); }, onError };
    if (reasonModal === 'return') returnLetterM.mutate(reason, opts);
    else if (reasonModal === 'returnReport') returnReportM.mutate(reason, opts);
    else if (reasonModal === 'cancelTrip') cancelTripM.mutate(reason, opts);
    else if (reasonModal === 'reject') { closeReason(); void reject(reason); }
  };
  const onExtendConfirm = (iso: string) => {
    extendM.mutate({ arrivalDate: iso }, {
      onSuccess: () => refetch(),
      onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
    });
  };
  const onDecideExtension = async (approve: boolean) => {
    const ok = await confirm({
      title: approve ? t('letters.extensionApprove') : t('letters.extensionReject'),
      message: t('letters.extensionDecideConfirm'),
      confirmLabel: approve ? t('letters.extensionApprove') : t('letters.extensionReject'),
      cancelLabel: t('common.cancel'),
      icon: approve ? 'check' : 'close',
      destructive: !approve,
    });
    if (!ok) return;
    decideExtM.mutate(approve, {
      onSuccess: () => refetch(),
      onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
    });
  };
  const onDeleteLetter = async () => {
    const ok = await confirm({
      title: t('letters.deleteConfirmTitle'),
      message: t('letters.deleteConfirmMessage'),
      confirmLabel: t('letters.deleteAction'),
      cancelLabel: t('common.cancel'),
      icon: 'close',
      destructive: true,
    });
    if (!ok) return;
    deleteLetterM.mutate(undefined, {
      // Hujjat endi yo'q — ro'yxatga qaytamiz (tafsilot 404 bo'lib qolmasin).
      // Chuqur havoladan ochilgan bo'lsa tarix yo'q — `router.back()` o'rniga
      // ro'yxat ochiladi. Split-view ichida navigatsiya yo'q: ro'yxat yangilanib
      // keyingi xatni o'zi tanlaydi.
      onSuccess: () => {
        toast.success(t('letters.deletedSuccess'));
        if (!embedded) goBackOr('/documents?seg=letters');
      },
      onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
    });
  };
  const onSubmitTrip = async () => {
    const ok = await confirm({
      title: t('letters.tripSubmitConfirmTitle'),
      message: t('letters.tripSubmitConfirmMessage'),
      confirmLabel: t('letters.tripSubmit'),
      cancelLabel: t('common.cancel'),
      icon: 'arrowUp',
    });
    if (!ok) return;
    submitTripM.mutate(undefined, {
      onSuccess: () => refetch(),
      onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
    });
  };
  const hasReport = !!(letter.report_content || letter.report_summary || letter.report_task);
  const openReportForm = () => router.push({ pathname: '/submit-report', params: { id: String(letterId) } });
  const onResetReport = async () => {
    const ok = await confirm({
      title: t('letters.reportResetConfirmTitle'),
      message: t('letters.reportResetConfirmMessage'),
      confirmLabel: t('letters.reportReset'),
      cancelLabel: t('common.cancel'),
      icon: 'edit',
      destructive: true,
    });
    if (!ok) return;
    resetReportM.mutate(undefined, {
      onSuccess: () => refetch(),
      onError: (e) => toast.error(getApiErrorMessage(e, t('letters.actionError'))),
    });
  };

  return renderRoot(
    <>
      <DetailHeader embedded={embedded} />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {letter.document_out_of_sync && (
          <View style={styles.warnCard} testID="letter-out-of-sync-warning">
            <Text style={styles.warnText}>{t('letters.docOutOfSyncWarning')}</Text>
          </View>
        )}

        <View style={styles.card}>
          <View style={[styles.badge, { backgroundColor: sc.bg, alignSelf: 'flex-start' }]}>
            <Text style={[styles.badgeText, { color: sc.fg }]}>{meta.label}</Text>
          </View>
          <Text style={styles.bigTitle}>
            {letterTypeLabel(letter.letter_type)}{displayNumber ? `  №${displayNumber}` : ''}
          </Text>
          {!!letter.letter_date && <Text style={styles.subMeta}>{t('letters.fieldDate')}: {dayjs(letter.letter_date).format('DD.MM.YYYY')}</Text>}
          {hasDoc && (
            <TouchableOpacity
              style={styles.docBtn}
              activeOpacity={0.85}
              onPress={() => openDoc('main')}
              testID="letter-open-document"
            >
              <Icon name="doc" size={16} color={colors.primary} />
              <Text style={styles.docBtnText}>{canEditDoc && fullEditor ? t('letters.editDocument') : t('letters.openDocument')}</Text>
            </TouchableOpacity>
          )}
          {/* GUVOHNOMA (safar varaqasi) — mobilда umuman ochib bo'lmasdi. */}
          {!!letter.guvohnoma_path && (
            <TouchableOpacity
              style={styles.docBtn}
              activeOpacity={0.85}
              onPress={() => openDoc('guvohnoma')}
              testID="letter-open-guvohnoma"
            >
              <Icon name="doc" size={16} color={colors.primary} />
              <Text style={styles.docBtnText}>{t('letters.openGuvohnoma')}</Text>
            </TouchableOpacity>
          )}
          {/* Muallif biriktirgan ILOVA. */}
          {!!letter.attachment_path && (
            <TouchableOpacity
              style={styles.docBtn}
              activeOpacity={0.85}
              onPress={() => openDoc('attachment')}
              testID="letter-open-attachment"
            >
              <Icon name="doc" size={16} color={colors.primary} />
              <Text style={styles.docBtnText} numberOfLines={1}>
                {letter.attachment_filename ? `${t('letters.openAttachment')} · ${letter.attachment_filename}` : t('letters.openAttachment')}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {!!letter.description && (
          <Section title={t('letters.sectionContent')}><Text style={styles.bodyText}>{letter.description}</Text></Section>
        )}

        {/* Web LetterDetailModal bilan bir xil maydonlar. Avval bu bo'limda
            FAQAT muallif + ikkita sana bor edi: borish filiali, viloyat, reja,
            yuboruvchi, rahbariyat, devonxona raqami, kelgan sana va asos buyruq
            mobilда UMUMAN ko'rinmasdi (webda ko'rinadi). */}
        <Section title={t('letters.sectionInfo')}>
          {!!authorName && <KV k={t('letters.fieldAuthor')} v={authorName} />}
          {isTrip && !!letter.submitter?.legal_name && (
            <KV k={t('letters.fieldSubmitter')} v={letter.submitter.legal_name} />
          )}
          {isTrip && !!managementNames && <KV k={t('letters.detailLeadership')} v={managementNames} />}
          {!isTrip && !!addresseeName && <KV k={t('letters.fieldAddressee')} v={addresseeName} />}
          {isTrip && !!destinationNames && (
            <KV k={t('letters.fieldDestinations')} v={destinationNames} />
          )}
          {isTrip && !!regionNames && <KV k={t('letters.fieldRegions')} v={regionNames} />}
          {!!letter.departure_date && <KV k={t('letters.fieldDeparture')} v={dayjs(letter.departure_date).format('DD.MM.YYYY')} />}
          {!!letter.arrival_date && <KV k={t('letters.fieldReturn')} v={dayjs(letter.arrival_date).format('DD.MM.YYYY')} />}
          {!!letter.actual_return_date && (
            <KV k={t('letters.fieldActualReturn')} v={dayjs(letter.actual_return_date).format('DD.MM.YYYY')} />
          )}
          {(!!letter.basis_decree_number || perms.canSetBasis) && (
            <KV
              k={t('letters.fieldBasisDecree')}
              v={letter.basis_decree_number
                ? letter.basis_decree_number
                  + (letter.basis_decree_date ? ` — ${dayjs(letter.basis_decree_date).format('DD.MM.YYYY')}` : '')
                : '—'}
            />
          )}
          {perms.canSetBasis && (
            <TouchableOpacity
              style={styles.inlineBtn}
              activeOpacity={0.8}
              onPress={() => setBasisOpen(true)}
              testID="letter-basis-decree"
            >
              <Text style={styles.inlineBtnText}>
                {letter.basis_decree_number ? t('letters.editAction') : t('letters.basisDecreeSet')}
              </Text>
            </TouchableOpacity>
          )}
          {!!letter.guvohnoma_number && (
            <KV k={t('letters.fieldGuvohnomaNumber')} v={letter.guvohnoma_number} />
          )}
          <KV
            k={t('letters.fieldRegistry')}
            v={letter.registered_number
              ? `${letter.registered_number}${letter.registered_date ? ` — ${dayjs(letter.registered_date).format('DD.MM.YYYY')}` : ''}`
              : t('letters.registryNotRegistered')}
          />
        </Section>

        {/* Safar REJASI (maqsad/vazifa) — webda alohida bo'lim, mobilда yo'q edi. */}
        {!!letter.work_plan && (
          <Section title={t('letters.sectionWorkPlan')}>
            <Text style={styles.bodyText}>{letter.work_plan}</Text>
          </Section>
        )}

        {/* Uzaytirish so'rovi rahbariyat tasdig'ini kutmoqda. */}
        {letter.status === 'extension_review' && !!letter.extension_requested_date && (
          <View style={styles.warnCard}>
            <Text style={styles.warnText}>
              {t('letters.extensionPending', {
                date: dayjs(letter.extension_requested_date).format('DD.MM.YYYY'),
              })}
              {letter.extension_note ? `\n${letter.extension_note}` : ''}
            </Text>
          </View>
        )}

        {isTrip && <TripVehicleSection letter={letter} user={user} onChanged={refetch} />}
        {/* O'chirilgan xatning safar so'rovlari ham qayta yaratilmasin (404). */}
        {!deleted && <TripMovementsSection letter={letter} user={user} onChanged={refetch} />}
        {isTrip && !deleted && <TripAttendanceSection letter={letter} />}

        {/* Bildirgi/ariza kelishuvi — kelishuvchilar holati va amallar. */}
        <AgreementSection letter={letter} employeeId={employeeId} onChanged={refetch} />

        {timeline.length > 0 && (
          <Section title={t('letters.sectionSigners')}>
            {timeline.map((entry) => <SignerRow key={entry.key} item={entry} />)}
          </Section>
        )}

        {/* ── Trip report section (xizmat safari, OLD flow) ── */}
        {letter.status === 'report_returned' && !!letter.return_reason && (
          <View style={styles.rejectCard}>
            <Text style={styles.rejectTitle}>{t('letters.reportReturnedReason')}</Text>
            <Text style={styles.rejectText}>{letter.return_reason}</Text>
          </View>
        )}

        {hasReport && (
          <Section title={t('letters.sectionReport')}>
            {!!letter.report_number && <KV k={t('letters.reportNumber')} v={letter.report_number} />}
            {/* The chancellery's OWN registration number/stamp for the report (web LetterDetailModal:1238). */}
            {!!letter.report_registered_number && <KV k={t('letters.reportRegisteredNumber')} v={letter.report_registered_number} />}
            {!!letter.report_date && <KV k={t('letters.reportDate')} v={dayjs(letter.report_date).format('DD.MM.YYYY')} />}
            {letter.manual_report_edit && (
              <Text style={styles.manualEditNote}>{t('letters.reportManualEditNote')}</Text>
            )}
            {!!letter.report_summary && <KV k={t('letters.reportSummary')} v={letter.report_summary} />}
            {!!letter.report_task && <KV k={t('letters.reportTask')} v={letter.report_task} />}
            {!!letter.report_content && (
              <View style={styles.reportBody}>
                <Text style={styles.reportBodyLabel}>{t('letters.reportContent')}</Text>
                <Text style={styles.bodyText}>{letter.report_content}</Text>
              </View>
            )}
            {/* Hisobot DOCX'i — web ham uni ko'ruvchida ochadi (yuklamaydi). */}
            <TouchableOpacity
              style={styles.docBtn}
              activeOpacity={0.85}
              onPress={() => openDoc('report')}
              testID="letter-open-report-doc"
            >
              <Icon name="doc" size={16} color={colors.primary} />
              <Text style={styles.docBtnText}>{canEditReport && fullEditor ? t('letters.editReportDocument') : t('letters.openReportDocument')}</Text>
            </TouchableOpacity>
          </Section>
        )}

        {perms.canSend && (
          <TouchableOpacity
            style={styles.submitTripBtn}
            activeOpacity={0.85}
            onPress={onSubmitTrip}
            disabled={submitTripM.isPending}
          >
            <Icon name="arrowUp" size={16} color={colors.onPrimary} />
            <Text style={styles.submitTripText}>{t('letters.tripSubmit')}</Text>
          </TouchableOpacity>
        )}

        {approveTripKind && (
          <TouchableOpacity
            style={styles.approveBtn}
            activeOpacity={0.85}
            onPress={() => approve(approveTripKind)}
            disabled={busy}
          >
            <Icon name="check" size={16} color={colors.onPrimary} />
            <Text style={styles.approveText}>
              {approveTripKind === 'registration'
                ? t('letters.approve_registration_action')
                : t('letters.tripApprove')}
            </Text>
          </TouchableOpacity>
        )}

        {perms.canConfirmRegistration && (
          <TouchableOpacity
            style={styles.approveBtn}
            activeOpacity={0.85}
            onPress={() => setConfirmRegOpen(true)}
          >
            <Icon name="check" size={16} color={colors.onPrimary} />
            <Text style={styles.approveText}>{t('letters.confirmRegistrationAction')}</Text>
          </TouchableOpacity>
        )}

        {(perms.canReport || perms.canResetReport) && (
          <View style={styles.reportActions}>
            {perms.canReport && (
              <TouchableOpacity style={styles.reportBtn} activeOpacity={0.85} onPress={openReportForm}>
                <Icon name="edit" size={16} color={colors.onPrimary} />
                <Text style={styles.reportBtnText}>{hasReport ? t('letters.reportEdit') : t('letters.reportSubmit')}</Text>
              </TouchableOpacity>
            )}
            {perms.canResetReport && (
              <TouchableOpacity
                style={[styles.reportBtn, styles.reportResetBtn]}
                activeOpacity={0.85}
                onPress={onResetReport}
                disabled={resetReportM.isPending}
              >
                <Text style={[styles.reportBtnText, { color: colors.error }]}>{t('letters.reportReset')}</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {!!(letter.rejection_reason || letter.rejected_by?.legal_name) && (
          <View style={styles.rejectCard}>
            <Text style={styles.rejectTitle}>
              {letter.rejected_by?.legal_name
                ? t('letters.rejectedBy', { name: letter.rejected_by.legal_name })
                : t('letters.rejectionReason')}
            </Text>
            {!!letter.rejection_reason && <Text style={styles.rejectText}>{letter.rejection_reason}</Text>}
          </View>
        )}

        {perms.canEdit && (
          <TouchableOpacity
            style={styles.editBtn}
            activeOpacity={0.85}
            onPress={() => router.push({ pathname: '/create-letter', params: { id: String(letterId) } })}
            testID="letter-edit"
          >
            <Icon name="edit" size={16} color={colors.primary} />
            <Text style={styles.editBtnText}>{t('letters.editAction')}</Text>
          </TouchableOpacity>
        )}

        {/* Rahbariyat uzaytirish so'rovini hal qiladi. */}
        {perms.canDecideExtension && (
          <View style={styles.reportActions}>
            <TouchableOpacity
              style={[styles.reportBtn, styles.reportResetBtn]}
              activeOpacity={0.85}
              onPress={() => onDecideExtension(false)}
              disabled={decideExtM.isPending}
              testID="letter-extension-reject"
            >
              <Text style={[styles.reportBtnText, { color: colors.error }]}>{t('letters.extensionReject')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.reportBtn}
              activeOpacity={0.85}
              onPress={() => onDecideExtension(true)}
              disabled={decideExtM.isPending}
              testID="letter-extension-approve"
            >
              <Icon name="check" size={16} color={colors.onPrimary} />
              <Text style={styles.reportBtnText}>{t('letters.extensionApprove')}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* KADR safar muddatini uzaytiradi. */}
        {perms.canExtend && (
          <TouchableOpacity
            style={styles.editBtn}
            activeOpacity={0.85}
            onPress={() => setExtendPickerOpen(true)}
            disabled={extendM.isPending}
            testID="letter-extend-trip"
          >
            <Icon name="calendar" size={16} color={colors.primary} />
            <Text style={styles.editBtnText}>{t('letters.extendTripAction')}</Text>
          </TouchableOpacity>
        )}

        {/* ── DEVONXONA / KADR amallari ── */}
        {perms.canReturnReport && (
          <TouchableOpacity
            style={styles.warnBtn}
            activeOpacity={0.85}
            onPress={() => { setReasonText(''); setReasonModal('returnReport'); }}
            testID="letter-return-report"
          >
            <Icon name="arrowDown" size={16} color={colors.warning} />
            <Text style={styles.warnBtnText}>{t('letters.returnReportAction')}</Text>
          </TouchableOpacity>
        )}

        {perms.canReturn && (
          <TouchableOpacity
            style={styles.warnBtn}
            activeOpacity={0.85}
            onPress={() => { setReasonText(''); setReasonModal('return'); }}
            testID="letter-return"
          >
            <Icon name="arrowDown" size={16} color={colors.warning} />
            <Text style={styles.warnBtnText}>{t('letters.returnAction')}</Text>
          </TouchableOpacity>
        )}

        {perms.canCancelTrip && (
          <TouchableOpacity
            style={styles.dangerBtn}
            activeOpacity={0.85}
            onPress={() => { setReasonText(''); setReasonModal('cancelTrip'); }}
            testID="letter-cancel-trip"
          >
            <Icon name="close" size={16} color={colors.error} />
            <Text style={styles.dangerBtnText}>{t('letters.cancelTripAction')}</Text>
          </TouchableOpacity>
        )}

        {perms.canDelete && (
          <TouchableOpacity
            style={styles.dangerBtn}
            activeOpacity={0.85}
            onPress={onDeleteLetter}
            disabled={deleteLetterM.isPending}
            testID="letter-delete"
          >
            <Icon name="trash" size={16} color={colors.error} />
            <Text style={styles.dangerBtnText}>{t('letters.deleteAction')}</Text>
          </TouchableOpacity>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {(canSign || canReject) && (
        <LetterActionBar
          busy={busy}
          onSign={canSign ? sign : undefined}
          onReject={canReject ? () => setReasonModal('reject') : undefined}
        />
      )}

      <BasisDecreeModal
        letterId={letterId}
        visible={basisOpen}
        initialNumber={letter.basis_decree_number}
        initialDate={letter.basis_decree_date}
        onClose={() => setBasisOpen(false)}
        onSaved={refetch}
      />

      <DatePickerModal
        visible={extendPickerOpen}
        value={letter.arrival_date ?? null}
        title={t('letters.extendTripAction')}
        onConfirm={onExtendConfirm}
        onClose={() => setExtendPickerOpen(false)}
      />

      <ReasonModal
        visible={reasonModal !== null}
        title={
          reasonModal === 'cancelTrip' ? t('letters.cancelTripAction')
            : reasonModal === 'returnReport' ? t('letters.returnReportAction')
              : reasonModal === 'reject' ? t('letters.rejectConfirmTitle')
                : t('letters.returnAction')
        }
        label={reasonModal === 'cancelTrip' ? t('letters.reasonOptionalLabel') : t('letters.reasonRequiredLabel')}
        placeholder={t('letters.reasonPlaceholder')}
        reason={reasonText}
        // Qaytarishda sabab MAJBURIY (backend min_length=1); bekor qilishda ixtiyoriy.
        required={reasonModal !== 'cancelTrip'}
        busy={returnLetterM.isPending || returnReportM.isPending || cancelTripM.isPending || busy}
        confirmLabel={t('common.confirm')}
        destructive={reasonModal === 'cancelTrip' || reasonModal === 'reject'}
        error={reasonError}
        onChangeReason={(v) => { setReasonText(v); if (reasonError) setReasonError(null); }}
        onClose={closeReason}
        onSubmit={runReason}
        testID="letter-reason-submit"
      />

      {perms.canConfirmRegistration && (
        <ConfirmRegistrationModal
          letter={letter}
          visible={confirmRegOpen}
          onClose={() => setConfirmRegOpen(false)}
          onConfirmed={refetch}
        />
      )}
    </>,
  );
}

const makeStyles = (c: ThemeColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.bg },
    embeddedRoot: { flex: 1, backgroundColor: c.bg },
    content: { paddingHorizontal: 16, paddingTop: 14 },
    card: { backgroundColor: c.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 2, borderBottomWidth: 4, borderColor: c.cardBorder, gap: 8 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
    badgeText: { fontSize: 12, ...ff('800') },
    bigTitle: { fontSize: 18, ...ff('900'), color: c.text },
    subMeta: { fontSize: 13, color: c.textMuted, ...ff('700') },
    docBtn: { marginTop: 6, backgroundColor: c.primarySoft, borderRadius: 12, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
    docBtnText: { color: c.primary, fontSize: 14, ...ff('800') },
    bodyText: { fontSize: 14, color: c.text, lineHeight: 21, ...ff('700') },
    warnCard: { backgroundColor: c.warningSoft, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.warning },
    warnText: { fontSize: 13, color: c.text, lineHeight: 19, ...ff('700') },
    manualEditNote: { fontSize: 12, color: c.warning, paddingHorizontal: 16, paddingBottom: 8, ...ff('700') },
    rejectCard: { backgroundColor: c.errorSoft, borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: c.error },
    rejectTitle: { fontSize: 13, ...ff('800'), color: c.error, marginBottom: 4 },
    rejectText: { fontSize: 13, color: c.text, lineHeight: 19, ...ff('700') },

    submitTripBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.primary, borderRadius: 12, paddingVertical: 14, marginBottom: 12, borderBottomWidth: 4, borderBottomColor: c.primaryShadow },
    submitTripText: { color: c.onPrimary, fontSize: 14, ...ff('800') },
    approveBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.success, borderRadius: 12, paddingVertical: 14, marginBottom: 12,
    },
    approveText: { color: c.onPrimary, fontSize: 14, ...ff('800') },
    reportBody: { marginTop: 8 },
    reportBodyLabel: { fontSize: 12, color: c.textMuted, marginBottom: 4, ...ff('700') },
    reportActions: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    reportBtn: {
      flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.primary, borderRadius: 12, paddingVertical: 14, borderBottomWidth: 4, borderBottomColor: c.primaryShadow },
    reportResetBtn: { flex: 0, paddingHorizontal: 18, backgroundColor: c.errorSoft, borderWidth: 1, borderColor: c.error },
    reportBtnText: { color: c.onPrimary, fontSize: 14, ...ff('800') },

    warnBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.warningSoft, borderWidth: 1, borderColor: c.warning,
      borderRadius: 12, paddingVertical: 14, marginBottom: 12,
    },
    warnBtnText: { color: c.warning, fontSize: 14, ...ff('800') },
    dangerBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.errorSoft, borderWidth: 1, borderColor: c.error,
      borderRadius: 12, paddingVertical: 14, marginBottom: 12,
    },
    dangerBtnText: { color: c.error, fontSize: 14, ...ff('800') },
    editBtn: {
      flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
      backgroundColor: c.primarySoft, borderRadius: 12, paddingVertical: 14, marginBottom: 12,
    },
    editBtnText: { color: c.primary, fontSize: 14, ...ff('800') },
    inlineBtn: {
      alignSelf: 'flex-end', marginTop: 4, backgroundColor: c.primarySoft,
      borderRadius: 9, paddingHorizontal: 14, paddingVertical: 7,
    },
    inlineBtnText: { color: c.primary, fontSize: 12, ...ff('800') },

  });
