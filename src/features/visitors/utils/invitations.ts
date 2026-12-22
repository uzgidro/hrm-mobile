// Guest invitations with a QR pass (web v2 InvitationsPanel): types and pure rules.
import dayjs from 'dayjs';
import type { User } from '@/types';

export type Invitation = {
  id: number;
  valid_from?: string | null;
  valid_until?: string | null;
  qr_path?: string | null;
  accepted_at?: string | null;
  finished_at?: string | null;
  is_invalid?: boolean | null;
  description?: string | null;
  invited_by_employee_name?: string | null;
};

/**
 * The server lets only an employee account with an employee card create one (`not_an_employee`).
 * The listed rows are already scoped to what the caller may change.
 */
export const canCreateInvitation = (user?: User | null): boolean => user?.type === 'employee' && !!user.employee?.id;

export type InvitationState = 'finished' | 'accepted' | 'expired' | 'open';

export function invitationState(i: Invitation): InvitationState {
  if (i.finished_at) return 'finished';
  if (i.accepted_at) return 'accepted';
  return i.is_invalid ? 'expired' : 'open';
}

export const invitationActions = (i: Invitation) => ({
  accept: !i.accepted_at && !i.finished_at,
  finish: !!i.accepted_at && !i.finished_at,
});

export type InvitationBody = { visitor_id: number; valid_from: string; valid_until: string; description: string | null };

/** The server stores local wall time, as the web's datetime-local field sends it. */
const localIso = (v: string) => dayjs(v).format('YYYY-MM-DDTHH:mm:ss');

export function buildInvitationBody(
  visitorId: number,
  from: string,
  until: string,
  note: string,
): { ok: true; body: InvitationBody } | { ok: false; error: string } {
  if (!dayjs(until).isAfter(dayjs(from))) return { ok: false, error: 'visitors.invite.rangeError' };
  return {
    ok: true,
    body: { visitor_id: visitorId, valid_from: localIso(from), valid_until: localIso(until), description: note.trim() || null },
  };
}
