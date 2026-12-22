import type { User, Workspace, WorkspaceCardFull } from '@/types';
import { isBranchAdmin, isSiteMasterAdmin } from '@/utils/roles';

// Mirrors of the backend gates (services/card.py, column.py, workspace.py).
// `isMasterAdmin` is not used on purpose: it includes ministr, whom the server rejects.

const privileged = (user?: User | null) => isSiteMasterAdmin(user) || isBranchAdmin(user);

/** Columns, project name and members: the project's creator or an admin account. */
export function isBoardOwner(ws: Pick<Workspace, 'created_by_id'> | undefined, user?: User | null): boolean {
  if (privileged(user)) return true;
  const me = user?.employee?.id;
  return me != null && ws?.created_by_id === me;
}

/** Creating a card needs an employee record (`not_an_employee`). */
export function canCreateCard(user?: User | null): boolean {
  return user?.employee?.id != null;
}

export interface CardRights {
  /** Fields, priority, members, labels, delete: creator or admin. */
  edit: boolean;
  /** Move, reorder, checklist, attachments: creator, assignee or admin. */
  work: boolean;
  /** Done, undone, reject: like `work`, but the server also needs an employee record. */
  status: boolean;
}

export function cardRights(
  card: Pick<WorkspaceCardFull, 'created_by_id' | 'members'> | undefined,
  user?: User | null
): CardRights {
  if (!card) return { edit: false, work: false, status: false };
  const me = user?.employee?.id;
  const creator = me != null && card.created_by_id === me;
  const assigned = me != null && (card.members ?? []).some((m) => m.member_id === me || m.member?.id === me);
  const edit = privileged(user) || creator;
  const work = edit || assigned;
  return { edit, work, status: work && me != null };
}
