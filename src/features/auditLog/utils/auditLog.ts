// Audit jurnali (web v2 `AuditLogPage` + `useAuditLogs` + `OnlineNowStrip`) — sof mantiq.
// Faqat o'qish. Ro'yxat serverda sahifalanadi (`audit-logs`, fastapi-pagination: items/total/page/
// size/pages), toifa sonlari `audit-logs/stats` dan (toifa filtrisiz — v2 bilan bir xil to'plam).
import type { Tone } from '@/ui';
import type { RowChange } from './actions';

export interface AuditLog {
  id: number;
  action?: string | null;
  /** What was really done; newer servers only. */
  kind?: string | null;
  method?: string | null;
  endpoint?: string | null;
  resource_type?: string | null;
  resource_id?: string | null;
  user_id?: number | null;
  employee_name?: string | null;
  /** Amal TEGIZGAN yozuvning filiali. */
  organization_branch_name?: string | null;
  /** Amalni bajargan xodim o'sha paytda ishlagan filial. */
  actor_branch_name?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  /** Middleware saqlagan so'rov tanasi (parol/token allaqachon `***`) + `target`/`deleted` nusxasi. */
  details?: unknown;
  created_at?: string | null;
  actor_role?: string | null;
  session_id?: number | string | null;
  status_code?: number | null;
  /** The screen it was done on, and the row in words; newer servers only. */
  page_title?: string | null;
  sentence?: string | null;
  changes?: RowChange[] | null;
  touched?: { title: string; changes?: RowChange[] | null }[] | null;
}

export interface AuditPage {
  items: AuditLog[];
  total: number;
  page: number;
  pages: number;
}

export interface AuditStats {
  total: number;
  byCategory: Record<string, number>;
}

export interface OnlineUser {
  user_id: number;
  name?: string | null;
  organization_branch_name?: string | null;
  devices?: OnlineDevice[];
}

export interface OnlineDevice {
  ip_address?: string | null;
  user_agent?: string | null;
  last_seen?: string | null;
  signed_in_at?: string | null;
  /** Separate sign-ins behind the same IP and browser. */
  sessions?: number;
}

export interface OnlinePeak {
  count: number;
  day?: string | null;
}

export interface OnlineDay {
  day: string;
  peak_count: number;
  peak_at?: string | null;
  avg_count?: number | null;
  approximate?: boolean;
}

/** Jurnal o'qiladigan beshta savol (server `category` parametri). */
export const AUDIT_CATEGORIES = ['changes', 'access', 'activity', 'errors', 'system'] as const;
/** Statistikada serverning toifasiz amallari `other` ostida keladi. */
export const STAT_CATEGORIES = [...AUDIT_CATEGORIES, 'other'] as const;

/** Middleware yozadigan `resource_type` qiymatlari (v2 `AUDIT_RESOURCE_TYPES`; noma'lumi server 422). */
export const AUDIT_RESOURCE_TYPES = [
  'employee',
  'letter',
  'order_act',
  'work_leave',
  'department',
  'job_position',
  'organization_branch',
  'visitor',
  'invitation',
  'document',
  'card',
  'vehicle',
  'holiday',
  'news_post',
  'support_ticket',
  'permission_group',
  'medical_checkup',
  'chairman_task',
  'admin',
  'auth',
  'session',
  'hierarchy',
  'staff_position',
  'work_schedule_day',
  'duty_day',
  'location',
  'master_admin',
  'multi_modal_user',
  'module_responsible',
  'medical_specialty',
  'kpi',
  'health_check',
  'zoom_meeting',
  'video_guide',
  'task_overdue',
  'folder',
  'llm',
  'attendance',
  'turnstile',
  'dashboard',
  'routing',
  'work_plan',
  'training',
  'inspection',
  'dictionary',
  'service_request',
  'custom_field',
  'vacancy_application',
  'learning',
  'report',
  'export',
  'registration',
  'system',
  'statistics',
  'notification',
  'monitoring',
] as const;

/** v2 `ACTION_META`: amal kodi → yorliq kaliti + ton. Kodlar tarjima qilinmaydi — faqat yorlig'i. */
export const ACTION_META: Record<string, { labelKey: string; tone: Tone }> = {
  CREATE: { labelKey: 'actionCreate', tone: 'success' },
  UPDATE: { labelKey: 'actionUpdate', tone: 'warning' },
  DELETE: { labelKey: 'actionDelete', tone: 'danger' },
  VIEW: { labelKey: 'actionView', tone: 'info' },
  PAGE_VIEW: { labelKey: 'actionPageView', tone: 'neutral' },
  LOGIN: { labelKey: 'actionLogin', tone: 'brand' },
  ERROR: { labelKey: 'actionError', tone: 'danger' },
  LOGOUT: { labelKey: 'actionLogout', tone: 'neutral' },
  EXPORT: { labelKey: 'actionExport', tone: 'info' },
  SEARCH: { labelKey: 'actionSearch', tone: 'neutral' },
  ASK: { labelKey: 'actionAsk', tone: 'brand' },
  EMAIL: { labelKey: 'actionEmail', tone: 'info' },
  EMAIL_FAIL: { labelKey: 'actionEmailFail', tone: 'danger' },
  PASSWORD: { labelKey: 'actionPassword', tone: 'warning' },
  attendance_period_lock: { labelKey: 'actionPeriodLock', tone: 'warning' },
  attendance_period_unlock: { labelKey: 'actionPeriodUnlock', tone: 'warning' },
  backup_created: { labelKey: 'actionBackup', tone: 'neutral' },
  backup_deleted: { labelKey: 'actionBackupDeleted', tone: 'danger' },
  system_emergency_shutdown: { labelKey: 'actionShutdown', tone: 'danger' },
  system_resume: { labelKey: 'actionResume', tone: 'success' },
  system_recovery: { labelKey: 'actionRecovery', tone: 'success' },
};

/** Server filtr qiymatini katta harfga o'tkazadi — kichik harfli tizim hodisalari filtrlanmaydi (v2). */
export const FILTER_ACTIONS = Object.keys(ACTION_META).filter((a) => a === a.toUpperCase());

export const isKnownResource = (r?: string | null): r is string =>
  !!r && (AUDIT_RESOURCE_TYPES as readonly string[]).includes(r);

export interface AuditFilters {
  /** Aktyorning `users.id` si — xodim id EMAS. */
  userId: number | null;
  userLabel: string;
  category: string;
  action: string;
  resource: string;
  branchId: number | null;
  /** '4xx' | '5xx' — faqat «Xatoliklar» toifasida. */
  status: string;
  from: string;
  to: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  userId: null,
  userLabel: '',
  category: '',
  action: '',
  resource: '',
  branchId: null,
  status: '',
  from: '',
  to: '',
};

/** Teskari oraliq — server 422; so'rov umuman yuborilmaydi. */
export const isRangeInvalid = (f: Pick<AuditFilters, 'from' | 'to'>) => !!f.from && !!f.to && f.from > f.to;

/** «Filtrlar» ostidagi tanlovlar soni (v2 `foldedCount`). */
export function foldedCount(f: AuditFilters): number {
  return [f.userId, f.category, f.action, f.resource, f.branchId, f.status, f.from, f.to].filter(
    (v) => v != null && v !== '',
  ).length;
}

/**
 * So'rov parametrlari. Server 422 beradigan qiymatlar yuborilmaydi (v2): noma'lum resurs turi,
 * «Xatoliklar»dan tashqaridagi status guruhi. Filial berilmasa — barcha filiallar (jurnal sarlavha
 * filialiga ergashmaydi; mobil `apiClient` filial qo'shmaydi).
 */
export function auditParams(f: AuditFilters, search: string, withCategory = true): Record<string, string | number> {
  const p: Record<string, string | number> = {};
  if (f.userId != null) p.user_id = f.userId;
  if (f.action) p.action = f.action;
  if (withCategory && f.category) p.category = f.category;
  if (f.category === 'errors' && (f.status === '4xx' || f.status === '5xx')) p.status_group = f.status;
  if (isKnownResource(f.resource)) p.resource_type = f.resource;
  if (f.from) p.date_from = f.from;
  if (f.to) p.date_to = f.to;
  const q = search.trim();
  if (q) p.search = q;
  if (f.branchId != null) p.organization_branch_id = f.branchId;
  return p;
}

export function actionMeta(a?: string | null): { labelKey: string | null; tone: Tone } {
  const m = a ? ACTION_META[a] : undefined;
  return m ? { labelKey: m.labelKey, tone: m.tone } : { labelKey: null, tone: 'neutral' };
}

/** Toifa plitkalari: noldan katta, kamayish tartibida (v2). */
export function categoryTiles(byCategory: Record<string, number>): [string, number][] {
  return Object.entries(byCategory)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
}

/** How many separate sign-ins an account has right now. */
export const entriesOf = (u: OnlineUser) => (u.devices ?? []).reduce((n, d) => n + (d.sessions ?? 1), 0);

/** `2026-12-27` moved by whole days. */
export const shiftDay = (day: string, by: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);

/** Newest first. An older server ignores the dates, so the range is kept here too. */
export const daysInRange = (rows: OnlineDay[], from: string, to: string) =>
  rows.filter((r) => r.day >= from && r.day <= to).sort((x, y) => (x.day < y.day ? 1 : -1));

/** v2 `shortAgent`: «Chrome 128 · Windows» — telefonni ofis kompyuteridan ajratishga yetadi. */
export function shortAgent(ua: string | null | undefined, appLabel: string): string {
  if (!ua) return '—';
  const v = (re: RegExp) => re.exec(ua)?.[1];
  const browser = v(/Edg\/(\d+)/)
    ? `Edge ${v(/Edg\/(\d+)/)}`
    : v(/OPR\/(\d+)/)
      ? `Opera ${v(/OPR\/(\d+)/)}`
      : v(/YaBrowser\/(\d+)/)
        ? `Yandex ${v(/YaBrowser\/(\d+)/)}`
        : v(/Chrome\/(\d+)/)
          ? `Chrome ${v(/Chrome\/(\d+)/)}`
          : v(/Firefox\/(\d+)/)
            ? `Firefox ${v(/Firefox\/(\d+)/)}`
            : /Version\/(\d+).*Safari/.test(ua)
              ? `Safari ${v(/Version\/(\d+)/)}`
              : /okhttp|Expo|Dart|CFNetwork/i.test(ua)
                ? appLabel
                : (ua.split(' ')[0] ?? ua);
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iOS/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} · ${os}` : browser;
}

// ── Yozuv tafsiloti: o'zgarishlar matn sifatida ────────────────────────────

const MAX_VALUE = 200;

/** Qiymatni bir qatorli matnga: bo'sh — «—», obyekt — ixcham JSON, uzuni qisqartiriladi. */
export function valueText(v: unknown): string {
  if (v == null || v === '') return '—';
  let s: string;
  if (typeof v === 'string') s = v;
  else if (typeof v === 'number' || typeof v === 'boolean') s = String(v);
  else {
    try {
      s = JSON.stringify(v);
    } catch {
      s = String(v);
    }
  }
  return s.length > MAX_VALUE ? `${s.slice(0, MAX_VALUE)}…` : s;
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

// ── Maxfiy qiymatlarni maskalash (himoyaning ikkinchi qatlami) ────────────────
// Server middleware `_SENSITIVE_KEYS` ro'yxatidagi kalitlarni `***` qiladi, lekin u ro'yxat to'liq
// emas — masalan LMS sozlamalaridagi `api_key` jurnalga OCHIQ tushadi. Shu bois mobil ham tafsilotni
// ko'rsatishdan oldin parol/token/sir/API kalit/JShShIR kalitlarini maskalaydi. Kalit nomining OXIRGI
// bo'lagi bo'yicha (snake/camel/kebab), shunda `token_count`, `passport_number` kabi maxfiy bo'lmagan
// kalitlar ko'rinib qoladi. Faqat satr va son maskalanadi: null, bo'sh satr va mantiqiy qiymat
// (`has_api_key: true`) sir emas. JShShIR: server PII sifatida `personal_identification_number` ni
// maskalaydi, lekin `pinfl` kalitini (kiosk/registratsiya tanalari) — yo'q; shu bois u ham shu yerda.

export const SECRET_MASK = '••••••';
const SENSITIVE_KEY = /(?:^|_)(?:pass(?:word)?|secret(?:_?key)?|token|api_?key|private_?key|pinfl)$/i;
const SERVER_MASK = '***';

/** `newPassword` / `api-key` / `API_KEY` → oxirgi bo'lagi bo'yicha tekshiriladi. */
export const isSensitiveKey = (key: string): boolean =>
  SENSITIVE_KEY.test(key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/[-\s.]+/g, '_'));

/** Xom (form-urlencoded) matndagi `api_key=...` kabi juftliklar. */
const maskPairs = (s: string) =>
  s.replace(/(^|[?&\s])([\w.-]+)=([^&\s]*)/g, (all, pre: string, k: string, v: string) =>
    v && isSensitiveKey(k) ? `${pre}${k}=${SECRET_MASK}` : all,
  );

const maskLeaf = (v: unknown): unknown =>
  (typeof v === 'string' && v !== '' && v !== SERVER_MASK) || typeof v === 'number' ? SECRET_MASK : v;

/** Chuqur nusxa: maxfiy kalitlar (istalgan chuqurlikda, massivlar ichida ham) qiymati `SECRET_MASK`. */
export function maskSecrets(v: unknown, underSecret = false): unknown {
  if (Array.isArray(v)) return v.map((x) => maskSecrets(x, underSecret));
  if (isPlain(v)) {
    return Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, maskSecrets(x, underSecret || isSensitiveKey(k))]),
    );
  }
  if (underSecret) return maskLeaf(v);
  return typeof v === 'string' ? maskPairs(v) : v;
}

const SNAPSHOT_META = new Set(['id', 'label']);
const ENVELOPE = new Set(['target', 'deleted', 'created', '_body']);

export interface AuditDetails {
  /** Old → new: middleware oldindan olgan `target` nusxasi va yuborilgan qiymat farq qilsa. */
  changes: { key: string; from: string; to: string }[];
  /** Qolgan yuborilgan maydonlar (`key: value`); maxfiylar server tomonidan `***`, qolganini `maskSecrets`. */
  fields: { key: string; value: string }[];
  /** Tahrir/o'chirishdan oldingi yozuv nomi (`target`/`deleted` `label`). */
  snapshot: { kind: 'target' | 'deleted'; label: string } | null;
  /** The record a POST made (`details.created`). */
  created?: string;
  /** To'liq tana (v2 `<pre>`, maxfiylari maskalangan); tana bo'lmasa `null`. */
  raw: string | null;
}

/**
 * Server `details` ni o'qiladigan ko'rinishga keltiradi. UPDATE/DELETE da middleware yozuvning
 * OLDINGI holatidan qisqa nusxa qo'shadi (`target` / `deleted`) — u bilan yuborilgan tanadagi bir
 * xil kalitlar solishtirilib «kalit: eski → yangi» qatorlari olinadi; qolganlari «kalit: qiymat».
 */
export function describeDetails(details: unknown): AuditDetails {
  const empty = details == null || (isPlain(details) && Object.keys(details).length === 0);
  if (empty) return { changes: [], fields: [], snapshot: null, raw: null };
  // Ko'rsatiladigan hamma narsa (tana, maydonlar, o'zgarishlar) maskalangan nusxadan; solishtirish
  // esa asl qiymatlar bilan — maxfiy kalit almashgani «•••••• → ••••••» bo'lib ko'rinsin.
  const masked = maskSecrets(details);
  let raw: string;
  try {
    raw = JSON.stringify(masked, null, 2) ?? String(masked);
  } catch {
    raw = String(masked);
  }
  if (!isPlain(details) || !isPlain(masked)) return { changes: [], fields: [], snapshot: null, raw };

  const kind = isPlain(details.deleted) ? 'deleted' : isPlain(details.target) ? 'target' : null;
  const snap = kind ? (details[kind] as Record<string, unknown>) : null;
  const shownSnap = kind ? (masked[kind] as Record<string, unknown>) : null;
  const pickBody = (d: Record<string, unknown>) =>
    isPlain(d._body) ? d._body : Object.fromEntries(Object.entries(d).filter(([k]) => !ENVELOPE.has(k)));
  const body = pickBody(details);
  const shownBody = pickBody(masked);

  const changes: AuditDetails['changes'] = [];
  const fields: AuditDetails['fields'] = [];
  for (const [key, value] of Object.entries(body)) {
    const shown = shownBody[key];
    if (snap && shownSnap && !SNAPSHOT_META.has(key) && key in snap && valueText(snap[key]) !== valueText(value)) {
      changes.push({ key, from: valueText(shownSnap[key]), to: valueText(shown) });
    } else {
      fields.push({ key, value: valueText(shown) });
    }
  }
  const label = shownSnap?.label;
  const made = isPlain(masked.created) ? masked.created : null;
  const created = made
    ? [made.label, made.id != null ? `#${made.id}` : null].filter((v) => v != null && v !== '').join(' ')
    : '';
  return {
    ...(created ? { created } : {}),
    changes,
    fields,
    snapshot: kind && label != null && label !== '' ? { kind, label: valueText(label) } : null,
    raw,
  };
}
