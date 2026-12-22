import type { IssuedPassword, MailStatus } from '../api/accounts';

export type MailLineKey =
  | 'noEmail' | 'notQueued' | 'sent' | 'failed' | 'superseded' | 'unknown' | 'sending';

/** Which sentence describes the credential e-mail (web v2 `SetPasswordModal`). */
export function mailLine(
  issued: Pick<IssuedPassword, 'email' | 'task_id'>,
  status: MailStatus | undefined,
  waitedTooLong: boolean,
): { key: MailLineKey; tone: 'success' | 'danger' | 'warning' | 'muted' } {
  if (!issued.email) return { key: 'noEmail', tone: 'warning' };
  if (!issued.task_id) return { key: 'notQueued', tone: 'danger' };
  if (status === 'sent') return { key: 'sent', tone: 'success' };
  if (status === 'failed') return { key: 'failed', tone: 'danger' };
  if (status === 'superseded') return { key: 'superseded', tone: 'warning' };
  // `pending` also answers an unknown task id, so the wait has to end on the client.
  return waitedTooLong ? { key: 'unknown', tone: 'danger' } : { key: 'sending', tone: 'muted' };
}
