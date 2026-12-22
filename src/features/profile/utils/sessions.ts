// Own active sessions (web v2 ProfileSessions): pure rules.
import dayjs from 'dayjs';
import type { User } from '@/types';

export type SessionRow = {
  id: number;
  ip_address?: string | null;
  user_agent?: string | null;
  device_name?: string | null;
  location?: string | null;
  created_at?: string | null;
  last_active?: string | null;
  revoked_at?: string | null;
  is_active?: boolean | null;
  is_current?: boolean | null;
};

export const MAX_SESSIONS_SHOWN = 12;

/** The server closes `/sessions` to guests and invited doctors (route allow-lists). */
export const canSeeSessions = (user?: User | null): boolean =>
  !!user && user.type !== 'guest' && user.type !== 'external-doctor';

/** Live sessions, this one first, then by last activity; `hidden` counts the older rest. */
export function visibleSessions(rows: SessionRow[]): { rows: SessionRow[]; hidden: number } {
  const live = rows.filter((r) => !r.revoked_at && r.is_active !== false);
  const sorted = [...live].sort((a, b) => {
    if (!!a.is_current !== !!b.is_current) return a.is_current ? -1 : 1;
    return String(b.last_active ?? b.created_at ?? '').localeCompare(String(a.last_active ?? a.created_at ?? ''));
  });
  return { rows: sorted.slice(0, MAX_SESSIONS_SHOWN), hidden: Math.max(0, sorted.length - MAX_SESSIONS_SHOWN) };
}

const MACHINE = /Mozilla\/|AppleWebKit|Gecko|Chrome\/|Safari\/|ANGLE|Direct3D|OpenGL|Win32|WebKit|okhttp|CFNetwork|Darwin/i;

/** `device_name` is often the raw user agent: reduce it to «browser · system» (web `deviceLabel`). */
export function deviceLabel(r: Pick<SessionRow, 'device_name' | 'user_agent'>): string {
  const name = (r.device_name ?? '').trim();
  if (name && !MACHINE.test(name) && name.length <= 40) return name;
  const ua = r.user_agent || name;
  // The phone app's own network stacks name no browser.
  if (/okhttp/i.test(ua)) return 'Android';
  if (/CFNetwork|Darwin/i.test(ua)) return 'iOS';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Safari\//.test(ua)
          ? 'Safari'
          : /Firefox\//.test(ua)
            ? 'Firefox'
            : '';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad|iOS/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return [browser, os].filter(Boolean).join(' · ') || '—';
}

/** `last_active` is written with `utcnow()` and sent without an offset. */
export function lastActive(value?: string | null): string | null {
  if (!value) return null;
  return dayjs(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`).format('DD.MM.YYYY HH:mm');
}
