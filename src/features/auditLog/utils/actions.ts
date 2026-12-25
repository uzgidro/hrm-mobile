// The action journal («Harakatlar»): what one person did, one row per action, told as a sentence.
import type { TFunction } from 'i18next';
import type { Tone } from '@/ui';
import { isKnownResource, valueText } from './auditLog';

export interface RowChange {
  field: string;
  label?: string | null;
  old?: unknown;
  new?: unknown;
}

export interface ActionRow {
  id: number;
  created_at?: string | null;
  happened_at?: string | null;
  user_id?: number | null;
  user_name?: string | null;
  user_role?: string | null;
  branch_name?: string | null;
  session_id?: number | string | null;
  source?: string | null;
  event: string;
  /** What was really done (a replaced photo is an UPDATE though the request created a file). */
  kind?: string | null;
  page?: string | null;
  page_title?: string | null;
  target?: string | null;
  place?: string | null;
  resource_type?: string | null;
  resource_id?: string | number | null;
  resource_label?: string | null;
  status_code?: number | null;
  ip_address?: string | null;
  user_agent?: string | null;
  details?: Record<string, unknown> | null;
  /** Newer servers tell the row in words themselves (Uzbek, or Russian with `lang=ru`). */
  sentence?: string | null;
  /** Already worded for reading: `label` is shown, `field` is the column's name. */
  changes?: RowChange[] | null;
  /** Other records changed by the same press; newer servers only. */
  touched?: { title: string; changes?: RowChange[] | null }[] | null;
  /** A second line under the sentence. */
  note?: string | null;
  error?: string | null;
}

export interface ActionPage {
  items: ActionRow[];
  total: number;
  page: number;
  pages: number;
}

export interface ActionStats {
  total: number;
  byGroup: Record<string, number>;
}

export const ACTION_GROUPS = ['all', 'pages', 'clicks', 'search', 'files', 'views', 'changes', 'replies', 'access', 'errors'] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

/** Event codes with a sentence of their own; anything else is «another action». */
export const ACTION_EVENTS = [
  'PAGE_OPEN', 'PAGE_LEAVE', 'CLICK', 'INPUT', 'SEARCH', 'FILTER', 'SUBMIT', 'WINDOW_OPEN',
  'IMAGE_OPEN', 'FILE_OPEN', 'DOWNLOAD', 'PRINT', 'COPY', 'VIEW', 'LIST', 'CREATE', 'UPDATE',
  'DELETE', 'LOGIN', 'LOGOUT', 'PASSWORD', 'EXPORT', 'ASK', 'ERROR', 'EMAIL_FAIL', 'FACE_LOGIN',
  'FACE_LOGIN_REJECT', 'SESSION_REFRESH_REFUSED', 'CHOICE', 'FILE_PICK', 'DRAG', 'MEDIA', 'PASTE',
  'SHORTCUT', 'AWAY', 'NOTICE', 'AUTO',
] as const;

const TONES: Record<string, Tone> = {
  CREATE: 'success', UPDATE: 'warning', DELETE: 'danger', ERROR: 'danger', EMAIL_FAIL: 'danger',
  FACE_LOGIN_REJECT: 'danger', SESSION_REFRESH_REFUSED: 'danger', LOGIN: 'brand', FACE_LOGIN: 'brand',
  PASSWORD: 'warning', VIEW: 'info', LIST: 'info', SEARCH: 'info', DOWNLOAD: 'info', EXPORT: 'info',
};
export const actionTone = (event: string): Tone => TONES[event] ?? 'neutral';

/** The server's `kind` of an action, each with its word and colour. */
const KIND_TONES: Record<string, Tone> = {
  CREATE: 'success', UPDATE: 'warning', DELETE: 'danger', EXPORT: 'info', VIEW: 'info', CHECK: 'info',
  APPROVE: 'success', REJECT: 'danger', CANCEL: 'danger', SIGN: 'success', SEND: 'brand', RETURN: 'warning',
  RESTORE: 'success', ARCHIVE: 'warning', CLOSE: 'neutral', FINISH: 'success', ACK: 'info', ASK: 'info',
  LOGIN: 'brand', LOGOUT: 'neutral',
};

/** The status badge of a row: by `kind`, by the event on an older server; `null` for a plain step. */
export function kindBadge(kind: string | null | undefined, event: string | null | undefined, t: TFunction) {
  const k = [kind, event].find((x) => !!x && x in KIND_TONES);
  return k ? { label: t(`auditLog.kind_${k}`), tone: KIND_TONES[k]! } : null;
}

const KNOWN_ROLES = new Set(['master-admin', 'admin', 'employee', 'multi-modal-user', 'chairman', 'hr', 'kpp', 'chancellery', 'deputy', 'ministr']);
/** A slug is never shown: a role nobody translated is «another role». */
export const roleLabel = (role: string, t: TFunction) =>
  KNOWN_ROLES.has(role) ? t(`auditLog.role_${role}`) : t('auditLog.role_other');

export const resourceName = (type: string | null | undefined, t: TFunction) =>
  type && isKnownResource(type) ? t(`auditLog.res_${type}`) : '';

const text = (v: unknown) => (v == null || v === '' ? '' : String(v));

function record(row: ActionRow, t: TFunction): string {
  const kind = resourceName(row.resource_type, t);
  const name = row.resource_label;
  return [kind, name ? `«${name}»` : ''].filter(Boolean).join(' ') || row.target || row.page_title || '—';
}

/** «2 soat 10 daqiqa», «4 daqiqa», «35 soniya». */
export function durationWords(seconds: number | null | undefined, t: TFunction): string {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return t('auditLog.dur_s', { n: s });
  const minutes = Math.round(s / 60);
  if (minutes < 60) return t('auditLog.dur_m', { n: minutes });
  const rest = minutes % 60;
  return [t('auditLog.dur_h', { n: Math.floor(minutes / 60) }), rest ? t('auditLog.dur_m', { n: rest }) : '']
    .filter(Boolean)
    .join(' ');
}

/** Where on the screen a press landed, in words instead of pixels. */
export function spotWords(details: Record<string, unknown> | null | undefined, t: TFunction): string {
  const { x, y, vw, vh } = (details ?? {}) as Record<string, unknown>;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number(vw) || !Number(vh)) return '';
  const third = (v: number, of: unknown) => Math.min(2, Math.max(0, Math.floor((v / Number(of)) * 3)));
  const row = ['top', 'middle', 'bottom'][third(y, vh)]!;
  const col = ['left', 'center', 'right'][third(x, vw)]!;
  return t(`auditLog.spot_${row}_${col}`);
}

/** The server's own sentence where it speaks the app's language, else one built here. */
export function rowSentence(row: ActionRow, t: TFunction, lang: string): string {
  // The server writes Uzbek and Russian only.
  return (lang !== 'en' && row.sentence) || actionSentence(row, t);
}

/** `done` / `failed` in place of a status code; `null` when the row is not a request. */
export const resultKey = (status: number | null | undefined, failed = false) =>
  failed || (status ?? 0) >= 400 ? 'auditLog.failed' : status ? 'auditLog.done' : null;

/** «“Yopish” tugmasini bosdi», «“Zoom” sahifasida 12 soniya bo'ldi». */
export function actionSentence(row: ActionRow, t: TFunction): string {
  const d = row.details ?? {};
  const target = text(row.target);
  const say = (key: string, values: Record<string, unknown> = {}) => t(`auditLog.say_${key}`, values);
  const screen = row.page_title || row.page || '—';
  // A request filed as «created» may really have changed something that was there.
  const writes = ['CREATE', 'UPDATE', 'DELETE'];
  const event = writes.includes(row.event) && writes.includes(row.kind ?? '') ? row.kind! : row.event;
  switch (event) {
    case 'PAGE_OPEN':
      return say('PAGE_OPEN', { page: screen });
    case 'PAGE_LEAVE':
      return say('PAGE_LEAVE', { page: screen, seconds: Number(d.seconds) || 0 });
    case 'CLICK':
      if (target) return say(d.kind === 'other' ? 'CLICK_at' : 'CLICK', { target });
      return spotWords(d, t) ? say('CLICK_empty', { spot: spotWords(d, t) }) : say('CLICK_unnamed');
    case 'INPUT':
      return d.length != null
        ? say('INPUT', { target: target || '—', length: d.length })
        : say('INPUT_secret', { target: target || '—' });
    case 'SEARCH': {
      return say('SEARCH', { query: valueText(d.query ?? target) });
    }
    case 'FILTER': {
      const changes = (d.changes ?? {}) as Record<string, unknown>;
      const list = Object.entries(changes)
        .map(([k, v]) => `${k}: ${Array.isArray(v) ? `${valueText(v[0])} → ${valueText(v[1])}` : valueText(v)}`)
        .join(', ');
      return say('FILTER', { changes: list || target || '—' });
    }
    case 'COPY':
      return d.length != null ? say('COPY', { length: d.length }) : say('COPY_plain');
    case 'VIEW':
    case 'CREATE':
    case 'UPDATE':
    case 'DELETE':
      return say(event, { record: record(row, t) });
    case 'LIST': {
      const q = (d.query ?? {}) as Record<string, unknown>;
      // Only what the person typed: the other parameters are the program's words.
      const query = text(q.search ?? q.q ?? q.query);
      const what = resourceName(row.resource_type, t) || screen;
      return query ? say('LIST_query', { what, query }) : say('LIST', { what });
    }
    case 'LOGIN':
    case 'LOGOUT':
    case 'PASSWORD':
    case 'FACE_LOGIN':
    case 'FACE_LOGIN_REJECT':
    case 'SESSION_REFRESH_REFUSED':
    case 'ASK':
      return say(row.event);
    case 'ERROR':
    case 'EMAIL_FAIL':
      return say(row.event, { what: row.error || target || record(row, t) });
    case 'CHOICE':
      return d.value != null
        ? say('CHOICE', { target: target || '—', value: valueText(d.value) })
        : say('CHOICE_hidden', { target: target || '—' });
    case 'FILE_PICK': {
      const names = Array.isArray(d.names) ? d.names.join(', ') : '';
      return names ? say('FILE_PICK', { names }) : say('FILE_PICK_count', { n: Number(d.count) || 1 });
    }
    case 'DRAG':
      return say('DRAG', { target: target || '—', place: row.place || '—' });
    case 'MEDIA':
      return d.action === 'end'
        ? say('MEDIA_end', { target: target || '—', time: durationWords(Number(d.seconds), t) })
        : say(d.action === 'pause' ? 'MEDIA_pause' : 'MEDIA', { target: target || '—' });
    case 'PASTE':
      return say('PASTE', { target: target || '—' });
    case 'SHORTCUT':
      return target === 'PrintScreen' ? say('SCREENSHOT') : say('SHORTCUT', { target });
    case 'AWAY':
      return say('AWAY', { time: durationWords(Number(d.seconds), t) });
    case 'NOTICE':
      return target ? say('NOTICE', { target }) : say('NOTICE_hidden');
    case 'AUTO':
      return say('AUTO', { target: text(d.title) || target || '—' });
    case 'SUBMIT':
    case 'WINDOW_OPEN':
    case 'IMAGE_OPEN':
    case 'FILE_OPEN':
    case 'DOWNLOAD':
    case 'PRINT':
    case 'EXPORT':
      return say(row.event, { target: target || record(row, t) });
    default:
      return [say('OTHER'), target].filter(Boolean).join(' · ');
  }
}

export interface ActionFilters {
  group: ActionGroup;
  userId: number | null;
  userLabel: string;
  branchId: number | null;
  from: string;
  to: string;
}

/** Today in Tashkent (UTC+5, no summer time) as `YYYY-MM-DD`. */
export const tashkentToday = (now = Date.now()) => new Date(now + 5 * 3600_000).toISOString().slice(0, 10);

export function actionParams(f: ActionFilters, search: string, withGroup = true): Record<string, string | number> {
  const p: Record<string, string | number> = {};
  if (withGroup && f.group !== 'all') p.group = f.group;
  if (f.userId != null) p.user_id = f.userId;
  if (f.branchId != null) p.organization_branch_id = f.branchId;
  if (f.from) p.date_from = f.from;
  if (f.to) p.date_to = f.to;
  if (search.trim()) p.search = search.trim();
  return p;
}
