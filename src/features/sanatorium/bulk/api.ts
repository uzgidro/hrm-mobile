// Requests of the Excel import / export / bulk edit round. Files go through `lib/saveFile` (the
// export lands in a folder the user picks), uploads through `api/formFile` — no native module is added.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import i18n from '@/i18n';
import { downloadAndSave, type SaveResult } from '@/lib/saveFile';
import { sanKeys } from '../api/queries';
import { sanErrorMessage } from '../utils/sanatorium';
import type { BulkBody, BulkEntity, BulkResult, ImportPreview, ImportResult, RoomsCreateBody } from './types';

export const excelUrl = (entity: BulkEntity, part: 'template' | 'export' | 'preview' | 'commit') => `sanatorium/excel/${entity}/${part}`;
export const bulkUrl = (entity: BulkEntity) => `sanatorium/bulk/${entity}`;
export const BULK_ROOMS_CREATE = 'sanatorium/bulk/rooms/create';

export type ExportParams = Record<string, string | number | boolean | null | undefined>;

function clean(p: ExportParams): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined && v !== '') out[k] = v;
  return out;
}

/** The server writes texts in uz or ru: Cyrillic Uzbek reads the Latin file, English reads Russian. */
export const fileLang = (): 'uz' | 'ru' => ((i18n.language ?? '').startsWith('uz') ? 'uz' : (i18n.language ?? '').startsWith('ru') || (i18n.language ?? '').startsWith('en') ? 'ru' : 'uz');

const stamp = () => new Date().toISOString().slice(0, 10);

export function downloadTemplate(entity: BulkEntity): Promise<SaveResult> {
  return downloadAndSave({ url: excelUrl(entity, 'template'), method: 'GET', params: { lang: fileLang() } }, `${entity}-template.xlsx`);
}

/** `ids` (the selected rows) narrows the export; otherwise the screen's filters apply. */
export function downloadExport(entity: BulkEntity, params: ExportParams, ids?: number[]): Promise<SaveResult> {
  const p = { ...clean(params), lang: fileLang(), ...(ids && ids.length > 0 ? { ids: ids.join(',') } : {}) };
  return downloadAndSave({ url: excelUrl(entity, 'export'), method: 'GET', params: p }, `${entity}-${stamp()}.xlsx`);
}

async function upload<T>(entity: BulkEntity, part: 'preview' | 'commit', file: UploadFile, fileHash?: string): Promise<T> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  if (fileHash) fd.append('file_hash', fileHash);
  const res = await apiClient.post<T>(excelUrl(entity, part), fd, { params: { lang: fileLang() }, headers: { 'Content-Type': 'multipart/form-data' }, timeout: 300_000 });
  return res.data;
}

export const previewImport = (entity: BulkEntity, file: UploadFile) => upload<ImportPreview>(entity, 'preview', file);
export const commitImport = (entity: BulkEntity, file: UploadFile, fileHash: string) => upload<ImportResult>(entity, 'commit', file, fileHash);

export const runBulk = async (entity: BulkEntity, body: BulkBody): Promise<BulkResult> => (await apiClient.post<BulkResult>(bulkUrl(entity), body, { params: { lang: fileLang() } })).data;
export const createRooms = async (body: RoomsCreateBody): Promise<BulkResult> => (await apiClient.post<BulkResult>(BULK_ROOMS_CREATE, body, { params: { lang: fileLang() } })).data;

/**
 * True once the server knows the Excel endpoints. A GET on the POST-only preview route answers 405 where
 * the route exists and 404 where it does not (an older server) — so no button is drawn for an old server.
 * Unknown (still asking, or no connection) counts as "not available".
 */
export function useExcelSupport(enabled = true): boolean {
  const q = useQuery({
    queryKey: [...sanKeys.all, 'excel-support'],
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async () => (await apiClient.get(excelUrl('rooms', 'preview'), { validateStatus: () => true })).status !== 404,
  });
  return q.data === true;
}

/** The file-level errors come with a `message` already in the request language: show it as it is. */
export function bulkErrorText(e: unknown, fallback: string): string {
  const d = (e as { response?: { data?: { detail?: unknown } } })?.response?.data?.detail as { code?: unknown; message?: unknown } | undefined;
  if (d && typeof d === 'object' && typeof d.code === 'string' && typeof d.message === 'string' && d.message.trim()) return d.message;
  return sanErrorMessage(e, fallback);
}

/** Drops every cached sanatorium list after a commit / bulk edit changed rows. */
export function useRefreshSan(): () => void {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: sanKeys.all });
}
