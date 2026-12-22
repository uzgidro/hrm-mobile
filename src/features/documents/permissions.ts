// What the backend accepts for documents; rows show only those actions.
import type { DocumentFolder, HrmFile, User } from '@/types';
import { isSiteMasterAdmin } from '@/utils/roles';

/** `POST files/upload`: an employee profile (or master-admin) and write access to the folder. */
export function canUploadTo(folder: DocumentFolder | null, user?: User | null): boolean {
  if (!user?.employee?.id && !isSiteMasterAdmin(user)) return false;
  return !folder || folder.can_add_file === true;
}

/** A share link needs sharing rights, not just edit: owner, file editor or folder manager. */
function canShare(file: HrmFile, folder: DocumentFolder | null, employeeId?: number): boolean {
  if (file.can_edit !== true || !employeeId) return false;
  const inList = (list?: { id: number }[] | null) => (list ?? []).some((p) => p.id === employeeId);
  if (file.created_by_id === employeeId || inList(file.editors)) return true;
  return !!folder && (folder.created_by_id === employeeId || inList(folder.editors));
}

export function fileActions(file: HrmFile, folder: DocumentFolder | null, employeeId?: number) {
  const modify = file.can_edit === true;
  return { rename: modify, remove: modify, share: canShare(file, folder, employeeId) };
}

/** A renamed file keeps its extension, otherwise it can no longer be opened. */
export function keepExtension(next: string, previous: string): string {
  const name = next.trim();
  const dot = previous.lastIndexOf('.');
  if (!name || dot <= 0) return name;
  const ext = previous.slice(dot);
  return name.toLowerCase().endsWith(ext.toLowerCase()) ? name : `${name}${ext}`;
}
