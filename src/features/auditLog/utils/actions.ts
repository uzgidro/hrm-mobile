// The action journal («Harakatlar»): what one person did, one row per action, told as a sentence.
import type { TFunction } from 'i18next';
import type { Tone } from '@/ui';
import { isKnownResource, valueText } from './auditLog';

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

export const ACTION_GROUPS = ['all', 'pages', 'clicks', 'search', 'files', 'views', 'changes', 'access', 'errors'] as const;
export type ActionGroup = (typeof ACTION_GROUPS)[number];

/** Event codes with a sentence of their own; anything else shows its code. */
export const ACTION_EVENTS = [
  'PAGE_OPEN', 'PAGE_LEAVE', 'CLICK', 'INPUT', 'SEARCH', 'FILTER', 'SUBMIT', 'WINDOW_OPEN',
  'IMAGE_OPEN', 'FILE_OPEN', 'DOWNLOAD', 'PRINT', 'COPY', 'VIEW', 'LIST', 'CREATE', 'UPDATE',
  'DELETE', 'LOGIN', 'LOGOUT', 'PASSWORD', 'EXPORT', 'ASK', 'ERROR', 'EMAIL_FAIL', 'FACE_LOGIN',
  'FACE_LOGIN_REJECT', 'SESSION_REFRESH_REFUSED',
] as const;

const TONES: Record<string, Tone> = {
  CREATE: 'success', UPDATE: 'warning', DELETE: 'danger', ERROR: 'danger', EMAIL_FAIL: 'danger',
  FACE_LOGIN_REJECT: 'danger', SESSION_REFRESH_REFUSED: 'danger', LOGIN: 'brand', FACE_LOGIN: 'brand',
  PASSWORD: 'warning', VIEW: 'info', LIST: 'info', SEARCH: 'info', DOWNLOAD: 'info', EXPORT: 'info',
};
export const actionTone = (event: string): Tone => TONES[event] ?? 'neutral';

const KNOWN_ROLES = new Set(['master-admin', 'admin', 'employee', 'multi-modal-user', 'chairman', 'hr', 'kpp', 'chancellery', 'deputy', 'ministr']);
/** A role slug nobody translated is shown as it is. */
export const roleLabel = (role: string, t: TFunction) =>
  KNOWN_ROLES.has(role) ? t(`auditLog.role_${role}`) : role;

export const resourceName = (type: string | null | undefined, t: TFunction) =>
  type ? (isKnownResource(type) ? t(`auditLog.res_${type}`) : type) : '';

const text = (v: unknown) => (v == null || v === '' ? '' : String(v));

function record(row: ActionRow, t: TFunction): string {
  const kind = resourceName(row.resource_type, t);
  const name = row.resource_label || (row.resource_id != null && row.resource_id !== '' ? `#${row.resource_id}` : '');
  return [kind, name ? `«${name}»` : ''].filter(Boolean).join(' ') || row.target || row.page_title || '—';
}

/** «“Yopish” tugmasini bosdi», «“Zoom” sahifasida 12 soniya bo'ldi». */
export function actionSentence(row: ActionRow, t: TFunction): string {
  const d = row.details ?? {};
  const target = text(row.target);
  const say = (key: string, values: Record<string, unknown> = {}) => t(`auditLog.say_${key}`, values);
  const screen = row.page_title || row.page || '—';
  switch (row.event) {
    case 'PAGE_OPEN':
      return say('PAGE_OPEN', { page: screen });
    case 'PAGE_LEAVE':
      return say('PAGE_LEAVE', { page: screen, seconds: Number(d.seconds) || 0 });
    case 'CLICK':
      if (target) return say(d.kind === 'other' ? 'CLICK_at' : 'CLICK', { target });
      return d.x != null ? say('CLICK_empty', { x: d.x, y: d.y }) : say('CLICK_unnamed');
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
      return say(row.event, { record: record(row, t) });
    case 'LIST': {
      const query = Object.entries((d.query ?? {}) as Record<string, unknown>)
        .map(([k, v]) => `${k}=${valueText(v)}`)
        .join(', ');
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
      return say(row.event, {
        what: [d.method, d.endpoint].filter(Boolean).join(' ') || target || record(row, t),
        status: row.status_code ?? '—',
      });
    case 'SUBMIT':
    case 'WINDOW_OPEN':
    case 'IMAGE_OPEN':
    case 'FILE_OPEN':
    case 'DOWNLOAD':
    case 'PRINT':
    case 'EXPORT':
      return say(row.event, { target: target || record(row, t) });
    default:
      return [row.event, target].filter(Boolean).join(' · ');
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
