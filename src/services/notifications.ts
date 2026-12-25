import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { Linking, Platform } from 'react-native';
import { apiClient } from '../api/client';
import { PUSH_TOKENS } from '../api/urls';
import type { IconName } from '../components/Icon';
import i18n from '@/i18n';
import { trackNotification } from './actionLog/events';

// expo-notifications is loaded lazily and defensively. Importing it at the top
// level throws in Expo Go (SDK 53+ removed remote push there), which would crash
// app startup since this file is imported for side effects in app/_layout.tsx.
// Requiring it on demand and treating an unavailable module as "no push" keeps
// the app running; a development build gets the real native module.
type NotificationsModule = typeof import('expo-notifications');
let cachedModule: NotificationsModule | null | undefined;

function getNotifications(): NotificationsModule | null {
  if (cachedModule === undefined) {
    try {
      cachedModule = require('expo-notifications') as NotificationsModule;
    } catch {
      cachedModule = null;
    }
  }
  return cachedModule;
}

// Push failures used to be swallowed by bare `catch {}` blocks with no trace at
// all — which is how the Android build shipped for a month without a single
// device ever registering a token (no Firebase config in the binary, so
// getExpoPushTokenAsync threw and everything below it silently no-oped). Every
// failure now leaves a tagged line, and `lastPushError` records the most recent
// one so a support call can ask "what does the log say".
let lastPushError: string | null = null;

function pushWarn(step: string, err?: unknown): void {
  lastPushError = `${step}: ${err instanceof Error ? err.message : String(err ?? '')}`;
  console.warn(`[push] ${lastPushError}`);
}

/** Diagnostics: the last push setup failure, or null if the last run was clean. */
export function getLastPushError(): string | null {
  return lastPushError;
}

// Foreground notifications: show banner + play sound. Guarded — a missing/limited
// native module must not throw at import.
try {
  getNotifications()?.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
} catch {}

// The channel id the backend stamps on every Expo message (`EXPO_ANDROID_CHANNEL_ID`
// in worker/tasks.py). Android 8+ takes importance/sound from the CHANNEL, not
// the message: with no channel of our own, pushes landed in an implicit
// low-importance one — tray-only, no heads-up banner, no sound.
//
// 2026-10-09 (xavfsizlik auditi): `default` kanali `lockscreenVisibility: PUBLIC`
// edi — bloklangan ekranda buyruq/xat matni, xodim ismi ko'rinardi. Kanal
// sozlamalarini yaratilgandan keyin O'ZGARTIRIB BO'LMAYDI, shuning uchun yangi id
// bilan PRIVATE kanal ochiladi (bloklangan ekranda faqat «HRM Uzgidro — yangi
// bildirishnoma»), eskisi o'chiriladi. Backend ham shu id'ni yuboradi.
export const ANDROID_CHANNEL_ID = 'hrm_private_v1';
const LEGACY_ANDROID_CHANNEL_IDS = ['default'];

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  const N = getNotifications();
  if (!N) return;
  try {
    await N.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
      name: i18n.t('notifications.channelName'),
      importance: N.AndroidImportance.MAX,
      sound: 'default',
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: N.AndroidNotificationVisibility.PRIVATE,
    });
    for (const id of LEGACY_ANDROID_CHANNEL_IDS) {
      await N.deleteNotificationChannelAsync(id).catch(() => {});
    }
  } catch (e) {
    pushWarn('android channel', e);
  }
}

/**
 * Tepada (heads-up) chiqadimi? Android 8+ da buni KANAL muhimligi belgilaydi va kanal yaratilgach
 * ilova uni ko'tara olmaydi — foydalanuvchi yoki telefon (MIUI/EMUI tejamkor rejimi) pasaytirgan
 * bo'lsa push faqat pastki ro'yxatga tushadi (2026-10-06: «telegramga o'xshab top panelda chiqmayapti»).
 * `heads_up` = HIGH/MAX, `silent` = DEFAULT va past, `off` = NONE, `unavailable` = iOS/web/modul yo'q.
 */
export type ChannelAlert = 'heads_up' | 'silent' | 'off' | 'unavailable';

export async function getAndroidChannelAlert(): Promise<ChannelAlert> {
  if (Platform.OS !== 'android') return 'unavailable';
  const N = getNotifications();
  if (!N) return 'unavailable';
  try {
    let ch = await N.getNotificationChannelAsync(ANDROID_CHANNEL_ID);
    if (!ch) {
      await ensureAndroidChannel();
      ch = await N.getNotificationChannelAsync(ANDROID_CHANNEL_ID);
    }
    if (!ch) return 'unavailable';
    if (ch.importance <= N.AndroidImportance.NONE && ch.importance !== N.AndroidImportance.UNKNOWN) return 'off';
    return ch.importance >= N.AndroidImportance.HIGH ? 'heads_up' : 'silent';
  } catch (e) {
    pushWarn('android channel read', e);
    return 'unavailable';
  }
}

/** Shu kanalning tizim sozlamalari («Qalqib chiquvchi», ovoz); bo'lmasa ilova bildirishnomalari. */
export async function openChannelSettings(packageName: string): Promise<void> {
  const pkg = { key: 'android.provider.extra.APP_PACKAGE', value: packageName };
  try {
    await Linking.sendIntent('android.settings.CHANNEL_NOTIFICATION_SETTINGS', [
      pkg,
      { key: 'android.provider.extra.CHANNEL_ID', value: ANDROID_CHANNEL_ID },
    ]);
  } catch {
    try {
      await Linking.sendIntent('android.settings.APP_NOTIFICATION_SETTINGS', [pkg]);
    } catch {
      await Linking.openSettings();
    }
  }
}

export async function requestNotificationPermissions(): Promise<boolean> {
  const N = getNotifications();
  if (!N) {
    pushWarn('native module', 'expo-notifications mavjud emas (Expo Go?)');
    return false;
  }
  if (!Device.isDevice) return false;
  try {
    const { status: existing } = await N.getPermissionsAsync();
    if (existing === 'granted') return true;
    const { status } = await N.requestPermissionsAsync();
    if (status !== 'granted') pushWarn('permission', `status=${status}`);
    return status === 'granted';
  } catch (e) {
    pushWarn('permission', e);
    return false;
  }
}

/** Current OS permission ('granted' | 'denied' | 'undetermined' | 'unavailable')
 *  without prompting — for the diagnostics screen. */
export async function getNotificationPermissionStatus(): Promise<string> {
  const N = getNotifications();
  if (!N || !Device.isDevice) return 'unavailable';
  try {
    const { status } = await N.getPermissionsAsync();
    return status;
  } catch {
    return 'unavailable';
  }
}

/** The token this device last registered with the backend (null = none yet). */
export function getRegisteredToken(): string | null {
  return registeredToken;
}

export async function getExpoPushToken(): Promise<string | null> {
  const N = getNotifications();
  try {
    if (!N || !Device.isDevice) return null;
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      (Constants as any).easConfig?.projectId ??
      undefined;
    const tokenData = await N.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
    return tokenData.data;
  } catch (e) {
    // The failure that mattered: on a build without google-services.json the
    // native FCM registration fails here, so no token ever reaches the backend.
    pushWarn('getExpoPushToken', e);
    return null;
  }
}

// The token this device last registered, so logout can unregister exactly it
// without depending on the native module still being reachable.
let registeredToken: string | null = null;

export async function registerTokenWithBackend(token: string): Promise<boolean> {
  try {
    await apiClient.post(PUSH_TOKENS, { token, platform: Platform.OS });
    registeredToken = token;
    lastPushError = null;
    return true;
  } catch (e) {
    // The backend now answers 403 when the account has no employee record
    // (it used to answer `201 {"ok": false}`, which read as success here).
    pushWarn('register', e);
    return false;
  }
}

/** Unbind this device from the current account. Called on logout so the next
 *  person to sign in on this phone never receives the previous user's pushes. */
export async function unregisterTokenWithBackend(): Promise<void> {
  const token = registeredToken ?? (await getExpoPushToken());
  if (!token) return;
  try {
    await apiClient.delete(PUSH_TOKENS, { data: { token, platform: Platform.OS } });
  } catch (e) {
    pushWarn('unregister', e);
  } finally {
    registeredToken = null;
  }
}

// Subscribe to foreground receipt + tap events. Returns an unsubscribe function.
// Routing is resolved here so callers never touch the native module directly.
export function addNotificationListeners(handlers: {
  onForeground: () => void;
  onTap: (route: string | null) => void;
}): () => void {
  const N = getNotifications();
  if (!N) return () => {};
  try {
    const received = N.addNotificationReceivedListener(() => handlers.onForeground());
    const response = N.addNotificationResponseReceivedListener((r) => {
      const { data, title } = r.notification.request.content;
      const route = routeForNotification(data);
      trackNotification(title, route);
      handlers.onTap(route);
    });
    return () => {
      received.remove();
      response.remove();
    };
  } catch {
    return () => {};
  }
}

// Resolve a navigation target from either:
//   • a push payload  → { type, order_act_id | letter_id | news_post_id, ... }
//   • an in-app row   → { notification_type, order_act_id | news_post_id, ... }
// Prefer a concrete deep-link id; otherwise fall back to the relevant list.
export function routeForNotification(data: any): string | null {
  if (!data) return null;
  const type: string = String(data.notification_type || data.type || '');
  const orderId = data.order_act_id;
  // Bularning HAMMASI in-app ro'yxatda ham keladi (NotificationRead sxemasi),
  // faqat push payloadida emas — shu bois tafsilotga to'g'ridan-to'g'ri o'tamiz.
  const letterId = data.letter_id;
  const newsId = data.news_post_id;
  const kpiEntryId = data.kpi_entry_id; // kpi_task_submitted/confirmed/rejected
  const workLeaveId = data.work_leave_id; // vaqtinchalik buyruq (ta'til/ruxsat)
  const ticketId = data.support_ticket_id; // texnik yordam murojaati
  const cardId = data.card_id; // loyiha vazifasi
  const workspaceId = data.workspace_id; // loyiha
  const visitorId = data.visitor_id; // mehmon keldi (push payload)
  const chronoTaskId = data.chrono_task_id; // topshiriqlar xronologiyasi (push payload)

  if (orderId) return `/order-detail?id=${orderId}`;
  // A referred candidate (department head). The decision notice goes to HR, who has no screen here.
  if (type === 'talent_referral') {
    return data.candidate_user_id ? `/nomzod?id=${data.candidate_user_id}` : '/nomzodlar';
  }
  if (type === 'talent_referral_decision') return null;
  // The push carries the task; the in-app row (no id column) opens the list.
  if (type.startsWith('chrono_')) return chronoTaskId ? `/topshiriq?id=${chronoTaskId}` : '/topshiriqlar-xronologiyasi';
  if (letterId) return `/letter-detail?id=${letterId}`;
  if (kpiEntryId) return `/kpi-entry?id=${kpiEntryId}`;
  // Doimiy o'tkazish buyrug'i: push `work_leave_id` bilan keladi, lekin qabul
  // qiluvchi filial kadri bu buyruqning egasi/imzolovchisi emas — tafsilot unga
  // «Topilmadi» beradi. Qaror navbatiga ochamiz (in-app qator bilan bir xil).
  if (type.startsWith('employee_transfer_order')) return '/vaqtinchalik-buyruqlar';
  if (workLeaveId) return `/leave-detail?id=${workLeaveId}`;
  if (ticketId) return `/texnik-yordam-detail?id=${ticketId}`;
  // Loyiha ekranlari mobilда BOR (loyihalar / loyiha-detail / karta tafsiloti) —
  // ilgari bu yerda "hali ekran yo'q" deb null qaytarilardi va loyiha
  // bildirishnomasini bosish hech qayerga olib bormasdi.
  // O'chirilgan karta / a'zolikdan chiqarilgan foydalanuvchi: push payloadida id bor, lekin
  // u yozuv endi yo'q yoki ko'rinmaydi — tafsilot «Topilmadi»/403 berardi. Ro'yxatga.
  if (type === 'card_deleted' || type === 'card_member_removed' || type === 'workspace_member_removed') {
    return '/loyihalar';
  }
  if (cardId) return `/loyiha-card-detail?id=${cardId}`;
  if (workspaceId) return `/loyiha-detail?id=${workspaceId}`;
  // The barrier manager's new request: decide it, the guest card has no buttons.
  if (type === 'parking_visitor_request') return '/mashina-sorovlari';
  // `visitor_arrived` pushes carry the visitor id — open the guest, not the list.
  if (visitorId) return `/mehmon-detail?id=${visitorId}`;
  if (newsId != null) return '/news';

  if (type.startsWith('order_act')) return '/documents?seg=orders';
  if (type.startsWith('business_trip')) return '/documents?seg=letters';
  // Safar bilan bog'liq YANGI turlar (2026-08-19). Ular `letter_id` bilan
  // keladi va yuqoridagi umumiy tarmoqdan o'tadi; id kelmagan (in-app) qatorda
  // xatlar ro'yxatiga tushamiz — 'business_trip' prefiksi ularga to'g'ri kelmaydi.
  if (type.startsWith('trip_')) return '/documents?seg=letters';
  if (type.startsWith('hr_order')) return '/work-leaves';
  if (type.startsWith('visitor')) return '/(tabs)/mehmonlar';
  if (type.startsWith('support_ticket')) return '/texnik-yordam';
  if (type.startsWith('news')) return '/news';
  if (type.startsWith('kpi')) return '/kpi';
  if (type.startsWith('work_leave')) return '/work-leaves';
  if (type.startsWith('letter')) return '/documents?seg=letters';
  if (type.startsWith('card') || type.startsWith('workspace')) return '/loyihalar';
  // Both screens exist on mobile; these used to return null (tap did nothing).
  if (type.startsWith('navbatchilik')) return '/navbatchilik';
  // Kadrga «xodimingiz boshqa filialda o'rindosh» — push o'sha xodimning id'si bilan
  // keladi; id'siz (in-app) qatorda — o'z profili (xodimning o'ziga kelgan xabar).
  if (type.startsWith('employee_assignment')) {
    return data.employee_id ? `/profile-detail?id=${data.employee_id}` : '/profile-detail';
  }
  // Zoom yig'ilishlari (zoom_decision, zoom_organizer_changed) — umumiy jadval.
  if (type.startsWith('zoom')) return '/zoom';
  // Tibbiy ko'rik (v2 notificationRoutes): xodimning O'Z xabarlari (muddat / natija) v2 da
  // profilning «Tibbiy» tabiga ochiladi — mobil'da u tab yo'q, joyida qolamiz; qolganlari
  // (kadrga `medical_checkup_due_hr` va h.k.) — reyestr.
  if (type === 'medical_checkup_due' || type === 'medical_result_recorded') return null;
  // Branch exam requests (new for the desk, answered for the requester) — v2 opens the requests page.
  if (type.startsWith('medical_exam_request')) return '/tibbiy-sorovlar';
  // The employee's own exam visit (planned, reminder, result): the register is closed to them.
  if (type.startsWith('medical_visit_')) return '/medical-exam';
  if (type.startsWith('medical')) return '/tibbiy-korik';
  // Avtopark (v2 notificationRoutes): narx xabarining o'z hujjati yo'q — tasdiqlovchini narxlar
  // tabiga; mashina so'rovlari (safar `letter_id` bilan kelsa yuqorida xatga ochiladi) — navbatga.
  if (type.startsWith('fuel_')) return '/avtopark?tab=fuel';
  if (type.startsWith('vehicle')) return '/avtopark?tab=requests';
  // v2 notificationRoutes pariteti (2026-10-06): bu oilalar sarlavha olgan, lekin bosilganda
  // hech qayerga olib bormasdi — v3 da ekranlari bor. `service_request` TEST'da 168 qator.
  if (type.startsWith('service_request')) return '/interaktiv-xizmatlar';
  // A learning push carries `course_id` (e.g. learning_course_assigned) — open the course page,
  // whose call to action continues straight into the player; without it, the hub.
  if (type.startsWith('learning_')) return data.course_id ? `/kurs-detail?id=${data.course_id}` : '/oquv-markazi';
  // Nomzodga o'z arizasi holati (nomzodlik arizasi interaktiv xizmatlarda); `vacancy` — kadrga.
  if (type === 'vacancy_application') return '/interaktiv-xizmatlar';
  if (type.startsWith('vacancy')) return '/shtat';
  if (type.startsWith('employee_transfer_order')) return '/vaqtinchalik-buyruqlar';
  if (type.startsWith('employee_transfer')) return '/employees-list';
  // Kunlik «Sizni kutmoqda» xulosasi — kutilayotganlar bosh sahifada.
  if (type === 'pending_action_digest') return '/';
  // Telefondan «Keldim» (2026-10-06): kadrga «uzoqdan belgi» — ro'yxat; xodimga «belgingiz
  // bekor qilindi» — o'z belgilari (sabab shu yerda ko'rinadi).
  if (type === 'mobile_checkin_far') return '/mobil-belgilar';
  if (type.startsWith('mobile_checkin')) return '/keldim';
  return null;
}

// Icon + i18n title-key for each notification_type. The KEYS of this map are the
// backend contract (the notification_type codes) and must not be renamed; only
// the title is translatable, so it is stored as a `notifications.*` catalog key
// rather than a literal string.
const NOTIF_META: Record<string, { titleKey: string; icon: IconName }> = {
  order_act_created: { titleKey: 'notifications.orderActCreated', icon: 'orders' },
  order_act_signed: { titleKey: 'notifications.orderActSigned', icon: 'check' },
  order_act_changes_requested: { titleKey: 'notifications.orderActChangesRequested', icon: 'edit' },
  business_trip_created: { titleKey: 'notifications.businessTripCreated', icon: 'briefcase' },
  business_trip_signed: { titleKey: 'notifications.businessTripSigned', icon: 'check' },
  business_trip_stamped: { titleKey: 'notifications.businessTripStamped', icon: 'check' },
  business_trip_rejected: { titleKey: 'notifications.businessTripRejected', icon: 'close' },
  business_trip_report_submitted: {
    titleKey: 'notifications.businessTripReportSubmitted',
    icon: 'briefcase',
  },
  business_trip_report_stamped: {
    titleKey: 'notifications.businessTripReportStamped',
    icon: 'briefcase',
  },
  business_trip_report_approved: {
    titleKey: 'notifications.businessTripReportApproved',
    icon: 'check',
  },
  business_trip_extension_requested: {
    titleKey: 'notifications.businessTripExtensionRequested',
    icon: 'calendar',
  },
  business_trip_extension_approved: {
    titleKey: 'notifications.businessTripExtensionApproved',
    icon: 'calendar',
  },
  business_trip_extension_rejected: {
    titleKey: 'notifications.businessTripExtensionRejected',
    icon: 'close',
  },
  news_post_created: { titleKey: 'notifications.newsPostCreated', icon: 'news' },
  workspace_created: { titleKey: 'notifications.workspaceCreated', icon: 'grid' },
  workspace_updated: { titleKey: 'notifications.workspaceUpdated', icon: 'grid' },
  workspace_member_added: { titleKey: 'notifications.workspaceMemberAdded', icon: 'users' },
  card_created: { titleKey: 'notifications.cardCreated', icon: 'checklist' },
  card_member_added: { titleKey: 'notifications.cardMemberAdded', icon: 'checklist' },
  card_completed: { titleKey: 'notifications.cardCompleted', icon: 'check' },
  card_rejected: { titleKey: 'notifications.cardRejected', icon: 'close' },
  card_comment_created: { titleKey: 'notifications.cardCommentCreated', icon: 'mail' },
  card_comment_mention: { titleKey: 'notifications.cardCommentMention', icon: 'mail' },
  card_deadline_approaching: { titleKey: 'notifications.cardDeadlineApproaching', icon: 'clock' },
  kpi_task_submitted: { titleKey: 'notifications.kpiTaskSubmitted', icon: 'checklist' },
  kpi_task_confirmed: { titleKey: 'notifications.kpiTaskConfirmed', icon: 'check' },
  kpi_task_rejected: { titleKey: 'notifications.kpiTaskRejected', icon: 'close' },
  // ── 2026-08-19 da backendga qo'shilgan turlar ────────────────────────────
  // Xodim uy filiali turniketidan o'tganda keladi: "Safar yakunlandimi?" —
  // xat tafsilotidagi "Safarni yakunlash" tugmasiga olib boradi.
  trip_return_confirm_prompt: { titleKey: 'notifications.tripReturnPrompt', icon: 'briefcase' },
  // Xodim safarni O'ZI yakunladi — KADR shu xabar bilan biladi.
  trip_self_finished: { titleKey: 'notifications.tripSelfFinished', icon: 'check' },
  // Tibbiy ko'rik moduli.
  medical_checkup_due: { titleKey: 'notifications.medicalCheckupDue', icon: 'clock' },
  medical_checkup_due_hr: { titleKey: 'notifications.medicalCheckupDueHr', icon: 'clock' },
  medical_result_recorded: { titleKey: 'notifications.medicalResultRecorded', icon: 'checklist' },
  // Vaqtinchalik buyruq (ta'til/ruxsat) muddati tugamoqda / tugadi.
  hr_order_soon: { titleKey: 'notifications.hrOrderSoon', icon: 'calendar' },
  hr_order_expired: { titleKey: 'notifications.hrOrderExpired', icon: 'calendar' },
  // Mehmon turniketdan o'tdi (taklif qilgan xodimga).
  visitor_arrived: { titleKey: 'notifications.visitorArrived', icon: 'guest' },
  // Zoom yig'ilishi so'roviga javob.
  zoom_decision: { titleKey: 'notifications.zoomDecision', icon: 'phone' },
  // Navbatchilikka biriktirildi.
  navbatchilik_assigned: { titleKey: 'notifications.navbatchilikAssigned', icon: 'calendar' },
  // ── 2026-08-20 auditi: backend yuboradigan, lekin xaritada yo'q edi ───────
  // Bular bazadagi eng ko'p uchraydigan turlar orasida edi (masalan
  // letter_agreement_requested 135 ta) va "Bildirishnoma" degan umumiy sarlavha
  // bilan chiqardi — foydalanuvchi nima haqda ekanini faqat matndan bilardi.
  letter_agreement_requested: { titleKey: 'notifications.letterAgreementRequested', icon: 'checklist' },
  letter_agreement_acted: { titleKey: 'notifications.letterAgreementActed', icon: 'check' },
  letter_registered: { titleKey: 'notifications.letterRegistered', icon: 'check' },
  letter_sent_to_registry: { titleKey: 'notifications.letterSentToRegistry', icon: 'mail' },
  letter_returned: { titleKey: 'notifications.letterReturned', icon: 'edit' },
  letter_deleted: { titleKey: 'notifications.letterDeleted', icon: 'close' },
  order_act_confirmed: { titleKey: 'notifications.orderActConfirmed', icon: 'check' },
  order_act_reapproval: { titleKey: 'notifications.orderActReapproval', icon: 'edit' },
  // Kelishilgandan KEYIN matn tahrirlandi — imzolar SAQLANADI, kelishganlarga
  // ogohlantirish boradi (backend 2026-08-21).
  order_act_text_edited: { titleKey: 'notifications.orderActTextEdited', icon: 'edit' },
  order_act_returned: { titleKey: 'notifications.orderActReturned', icon: 'edit' },
  order_act_deleted: { titleKey: 'notifications.orderActDeleted', icon: 'close' },
  business_trip_approved: { titleKey: 'notifications.businessTripApproved', icon: 'check' },
  business_trip_registered: { titleKey: 'notifications.businessTripRegistered', icon: 'check' },
  business_trip_arrival_due: { titleKey: 'notifications.businessTripArrivalDue', icon: 'calendar' },
  business_trip_arrived: { titleKey: 'notifications.businessTripArrived', icon: 'check' },
  business_trip_cancelled: { titleKey: 'notifications.businessTripCancelled', icon: 'close' },
  business_trip_pending_rahbar: { titleKey: 'notifications.businessTripPendingRahbar', icon: 'clock' },
  business_trip_guvohnoma_pending: { titleKey: 'notifications.businessTripGuvohnomaPending', icon: 'clock' },
  support_ticket_created: { titleKey: 'notifications.supportTicketCreated', icon: 'help' },
  support_ticket_taken: { titleKey: 'notifications.supportTicketTaken', icon: 'help' },
  support_ticket_done: { titleKey: 'notifications.supportTicketDone', icon: 'check' },
  support_ticket_invited: { titleKey: 'notifications.supportTicketInvited', icon: 'users' },
  support_ticket_rated: { titleKey: 'notifications.supportTicketRated', icon: 'check' },
  support_ticket_message: { titleKey: 'notifications.supportTicketMessage', icon: 'mail' },
  // 2026-09-13: types the backend emits that had no entry (fell back to the
  // family title). Keys = backend notification_type codes.
  business_trip_report_returned: { titleKey: 'notifications.businessTripReportReturned', icon: 'edit' },
  card_attachment_added: { titleKey: 'notifications.cardAttachmentAdded', icon: 'doc' },
  card_deleted: { titleKey: 'notifications.cardDeleted', icon: 'close' },
  card_member_removed: { titleKey: 'notifications.cardMemberRemoved', icon: 'users' },
  card_uncompleted: { titleKey: 'notifications.cardUncompleted', icon: 'edit' },
  card_updated: { titleKey: 'notifications.cardUpdated', icon: 'edit' },
  kpi_performance_created: { titleKey: 'notifications.kpiPerformanceCreated', icon: 'target' },
  kpi_performance_status: { titleKey: 'notifications.kpiPerformanceStatus', icon: 'target' },
  order_act_applied: { titleKey: 'notifications.orderActApplied', icon: 'check' },
  order_act_commented: { titleKey: 'notifications.orderActCommented', icon: 'mail' },
  support_ticket_reopened: { titleKey: 'notifications.supportTicketReopened', icon: 'help' },
  workspace_member_removed: { titleKey: 'notifications.workspaceMemberRemoved', icon: 'users' },
  employee_assignment_added: { titleKey: 'notifications.employeeAssignmentAdded', icon: 'users' },
  vehicle_requested: { titleKey: 'notifications.vehicleRequested', icon: 'briefcase' },
  vehicle_request_answered: { titleKey: 'notifications.vehicleRequestAnswered', icon: 'check' },
  // Avtopark TASDIQLOVCHISI bosqichi (backend 2026-08-21): so'rov avval unga
  // keladi, u tasdiqlagach BFD ga o'tadi. Sarlavhasiz bu turlar prefiks
  // zaxirasi bilan shunchaki "Transport" bo'lib chiqardi.
  vehicle_approval_needed: { titleKey: 'notifications.vehicleApprovalNeeded', icon: 'briefcase' },
  vehicle_approval_answered: { titleKey: 'notifications.vehicleApprovalAnswered', icon: 'check' },
  // Yoqilg'i narxi tasdiqlanishi kerak — bosilganda avtoparkning narxlar tabiga ochiladi.
  fuel_price_pending: { titleKey: 'notifications.fuelPricePending', icon: 'briefcase' },
  driver_trip_created: { titleKey: 'notifications.driverTripCreated', icon: 'briefcase' },
  workspace_deleted: { titleKey: 'notifications.workspaceDeleted', icon: 'close' },
  zoom_organizer_changed: { titleKey: 'notifications.zoomOrganizerChanged', icon: 'phone' },
  // 2026-09-17: yig'ilish Zoom'da boshlandi (HRM'dan «Boshlash» bosilmagan)
  // va bulut yozuvi tayyor — ikkalasi ham Zoom sahifasiga olib boradi.
  zoom_live_started: { titleKey: 'notifications.zoomLiveStarted', icon: 'phone' },
  zoom_recording_ready: { titleKey: 'notifications.zoomRecordingReady', icon: 'phone' },
  // Kunlik yig'ma: "sizni N ta hujjat kutmoqda".
  pending_action_digest: { titleKey: 'notifications.pendingActionDigest', icon: 'bell' },
  work_leave_requested: { titleKey: 'notifications.workLeaveRequested', icon: 'calendar' },
  work_leave_signed: { titleKey: 'notifications.workLeaveSigned', icon: 'check' },
  work_leave_rejected: { titleKey: 'notifications.workLeaveRejected', icon: 'close' },
  // 2026-09-22: types the live base carries that fell through to the generic
  // «Bildirishnoma» — measured on TEST (service requests alone: 117 rows).
  service_request: { titleKey: 'notifications.serviceRequest', icon: 'help' },
  employee_transfer_created: { titleKey: 'notifications.transferCreated', icon: 'briefcase' },
  employee_transfer_rejected: { titleKey: 'notifications.transferRejected', icon: 'close' },
  vacancy: { titleKey: 'notifications.vacancy', icon: 'briefcase' },
  vacancy_application: { titleKey: 'notifications.vacancyApplication', icon: 'briefcase' },
  learning_course_assigned: { titleKey: 'notifications.learningCourseAssigned', icon: 'checklist' },
  mobile_checkin_cancelled: { titleKey: 'notifications.mobileCheckinCancelled', icon: 'close' },
  mobile_checkin_far: { titleKey: 'notifications.mobileCheckinFar', icon: 'mapPin' },
  // Topshiriqlar xronologiyasi (2026-10-26)
  chrono_assigned_main: { titleKey: 'notifications.chronoAssignedMain', icon: 'target' },
  chrono_assigned: { titleKey: 'notifications.chronoAssigned', icon: 'target' },
  chrono_member_added: { titleKey: 'notifications.chronoMemberAdded', icon: 'users' },
  chrono_comment: { titleKey: 'notifications.chronoComment', icon: 'mail' },
  chrono_mention: { titleKey: 'notifications.chronoMention', icon: 'mail' },
  chrono_submitted: { titleKey: 'notifications.chronoSubmitted', icon: 'checklist' },
  chrono_task_submitted: { titleKey: 'notifications.chronoTaskSubmitted', icon: 'checklist' },
  chrono_approved: { titleKey: 'notifications.chronoApproved', icon: 'check' },
  chrono_returned: { titleKey: 'notifications.chronoReturned', icon: 'close' },
  chrono_task_returned: { titleKey: 'notifications.chronoTaskReturned', icon: 'close' },
  chrono_reopened: { titleKey: 'notifications.chronoReopened', icon: 'refresh' },
  chrono_completed: { titleKey: 'notifications.chronoCompleted', icon: 'checkDouble' },
  chrono_children_done: { titleKey: 'notifications.chronoChildrenDone', icon: 'checkDouble' },
  chrono_extension_requested: { titleKey: 'notifications.chronoExtRequested', icon: 'clock' },
  chrono_extension_approved: { titleKey: 'notifications.chronoExtApproved', icon: 'calendar' },
  chrono_extension_rejected: { titleKey: 'notifications.chronoExtRejected', icon: 'close' },
  chrono_deadline_changed: { titleKey: 'notifications.chronoDeadlineChanged', icon: 'calendar' },
  chrono_final_review: { titleKey: 'notifications.chronoFinalReview', icon: 'checkDouble' },
  chrono_extension_agreement: { titleKey: 'notifications.chronoExtAgreement', icon: 'clock' },
  chrono_extension_chair: { titleKey: 'notifications.chronoExtChair', icon: 'clock' },
  chrono_order_changed: { titleKey: 'notifications.chronoOrderChanged', icon: 'refresh' },
  chrono_coexecutor_added: { titleKey: 'notifications.chronoCoexecutorAdded', icon: 'users' },
  chrono_reuploaded: { titleKey: 'notifications.chronoReuploaded', icon: 'refresh' },
  chrono_handoff_agree: { titleKey: 'notifications.chronoHandoffAgree', icon: 'checklist' },
  chrono_handoff_complete: { titleKey: 'notifications.chronoHandoffComplete', icon: 'checklist' },
  chrono_control_feed: { titleKey: 'notifications.chronoControlFeed', icon: 'target' },
  chrono_deadline_reminder: { titleKey: 'notifications.chronoDeadlineReminder', icon: 'clock' },
  chrono_coexecutor_rejected: { titleKey: 'notifications.chronoCoexecutorRejected', icon: 'users' },
};

// Human-readable title + icon for an in-app notification, derived from its
// notification_type (the backend only sends a type code + a description body).
// The title is resolved via i18n.t() at call time, so it follows the CURRENT
// app language — a notification title re-renders correctly after a language
// switch. (The push BODY, which arrives as pre-composed text from the backend,
// cannot be translated on the client; only these client-generated titles can.)
export function notificationMeta(type: string): { title: string; icon: IconName } {
  const t = type || '';
  const meta = NOTIF_META[t];
  if (meta) return { title: i18n.t(meta.titleKey), icon: meta.icon };
  // Prefix fallbacks for any unmapped variants.
  if (t.startsWith('order_act'))
    return { title: i18n.t('notifications.orderFallback'), icon: 'orders' };
  if (t.startsWith('business_trip'))
    return { title: i18n.t('notifications.businessTripFallback'), icon: 'briefcase' };
  if (t.startsWith('news')) return { title: i18n.t('notifications.newsFallback'), icon: 'news' };
  if (t.startsWith('workspace'))
    return { title: i18n.t('notifications.workspaceFallback'), icon: 'grid' };
  if (t.startsWith('card')) return { title: i18n.t('notifications.cardFallback'), icon: 'checklist' };
  if (t.startsWith('kpi')) return { title: i18n.t('notifications.kpiFallback'), icon: 'target' };
  if (t.startsWith('work_leave'))
    return { title: i18n.t('notifications.workLeaveFallback'), icon: 'calendar' };
  // Quyidagi oilalarda umumiy zaxira sarlavha YO'Q edi — xaritada bo'lmagan
  // har qanday yangi tur "Bildirishnoma" bo'lib chiqardi.
  if (t.startsWith('letter'))
    return { title: i18n.t('notifications.letterFallback'), icon: 'mail' };
  if (t.startsWith('support_ticket'))
    return { title: i18n.t('notifications.supportFallback'), icon: 'help' };
  if (t.startsWith('vehicle') || t.startsWith('driver'))
    return { title: i18n.t('notifications.fleetFallback'), icon: 'briefcase' };
  if (t.startsWith('medical'))
    return { title: i18n.t('notifications.medicalFallback'), icon: 'clock' };
  if (t.startsWith('service_request'))
    return { title: i18n.t('notifications.serviceRequest'), icon: 'help' };
  if (t.startsWith('employee_transfer'))
    return { title: i18n.t('notifications.transferCreated'), icon: 'briefcase' };
  if (t.startsWith('vacancy')) return { title: i18n.t('notifications.vacancy'), icon: 'briefcase' };
  if (t.startsWith('learning'))
    return { title: i18n.t('notifications.learningCourseAssigned'), icon: 'checklist' };
  return { title: i18n.t('notifications.generic'), icon: 'bell' };
}
