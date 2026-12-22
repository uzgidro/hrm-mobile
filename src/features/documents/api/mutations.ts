import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import { FILE_ITEM, FILE_SHARE_LINK, FILE_UPLOAD, FOLDER_ITEM } from '@/api/urls';
import { Env } from '@/config/env';
import type { DocumentFolder } from '@/types';
import { documentKeys } from './queries';

/**
 * Only the file is in the body: folder and access are query parameters. A file put
 * into a folder starts with the folder's access (as on web); at the root it is private.
 */
export async function uploadFile(
  file: UploadFile,
  folder: DocumentFolder | null,
  onProgress?: (fraction: number) => void,
): Promise<unknown> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  const scope = folder?.scope ?? 'private';
  const res = await apiClient.post(FILE_UPLOAD, fd, {
    params: {
      scope,
      folder_id: folder?.id,
      group_can_edit: !!folder?.group_can_edit,
      shared_branch_ids: scope === 'branch' ? folder?.shared_branch_ids ?? undefined : undefined,
    },
    headers: { 'Content-Type': 'multipart/form-data' },
    // The default 30 s would cut a large upload off on a slow line.
    timeout: 0,
    onUploadProgress: (e) => {
      if (e.total) onProgress?.(Math.min(1, e.loaded / e.total));
    },
  });
  return res.data;
}

export const renameFile = (id: number, name: string) =>
  apiClient.patch(FILE_ITEM(id), { original_filename: name }).then((r) => r.data);
export const deleteFile = (id: number) => apiClient.delete(FILE_ITEM(id)).then((r) => r.data);
export const renameFolder = (id: number, name: string) =>
  apiClient.patch(FOLDER_ITEM(id), { name }).then((r) => r.data);
export const deleteFolder = (id: number) => apiClient.delete(FOLDER_ITEM(id)).then((r) => r.data);

/** The server's `path` is the old web address, so the link is built from the slug. */
export const createShareLink = (id: number) =>
  apiClient.post<{ share_slug: string }>(FILE_SHARE_LINK(id)).then((r) => `${Env.webUrl}/document/${r.data.share_slug}`);

/** One hook for the single writes; the caller shows the error. */
export function useDocumentWrite() {
  const qc = useQueryClient();
  return useMutation({
    meta: { skipErrorToast: true },
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSuccess: () => qc.invalidateQueries({ queryKey: documentKeys.all }),
  });
}
