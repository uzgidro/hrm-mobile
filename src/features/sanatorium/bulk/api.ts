// Requests of the Excel import / export / bulk edit round. Files go through `lib/saveFile` (the
// export lands in a folder the user picks), uploads through `api/formFile` — no native module is added.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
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

/** One id per opened preview: the server applies a write with the same id once, so a retry is safe. */
export function newOpId(): string {
  try {
    return Crypto.randomUUID();
  } catch {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = Math.floor(Math.random() * 16);
      return (c === 'x' ? r : (r % 4) + 8).toString(16);
    });
  }
}

/** True when no answer came back (timeout, lost connection): whether the write happened is unknown. */
export const isLostAnswer = (e: unknown): boolean => {
  const r = (e as { response?: { status?: number; data?: { detail?: { code?: unknown } } } } | undefined)?.response;
  if (!r) return true;
  // A 503 WITH a code is a plain refusal (nothing was written); any other 5xx leaves the result unknown.
  return (r.status ?? 0) >= 500 && !(r.status === 503 && typeof r.data?.detail?.code === 'string');
};

/** 409 `op_running`: the first call with this op_id is still working. */
export const isStillRunning = (e: unknown): boolean =>
  (e as { response?: { status?: number; data?: { detail?: { code?: unknown } } } } | undefined)?.response?.data?.detail?.code === 'op_running';

export const BULK_PART = 500;
const LONG = 300_000;

async function upload<T>(entity: BulkEntity, part: 'preview' | 'commit', file: UploadFile, fileHash?: string, opId?: string): Promise<T> {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  if (fileHash) fd.append('file_hash', fileHash);
  if (opId) fd.append('op_id', opId);
  const res = await apiClient.post<T>(excelUrl(entity, part), fd, { params: { lang: fileLang() }, headers: { 'Content-Type': 'multipart/form-data' }, timeout: LONG });
  return res.data;
}

export const previewImport = (entity: BulkEntity, file: UploadFile) => upload<ImportPreview>(entity, 'preview', file);
export const commitImport = (entity: BulkEntity, file: UploadFile, fileHash: string, opId: string) => upload<ImportResult>(entity, 'commit', file, fileHash, opId);

export const runBulk = async (entity: BulkEntity, body: BulkBody): Promise<BulkResult> =>
  (await apiClient.post<BulkResult>(bulkUrl(entity), body, { params: { lang: fileLang() }, timeout: LONG })).data;
export const createRooms = async (body: RoomsCreateBody): Promise<BulkResult> =>
  (await apiClient.post<BulkResult>(BULK_ROOMS_CREATE, body, { params: { lang: fileLang() }, timeout: LONG })).data;

/**
 * More than 500 ids are sent in parts of 500; part i carries `opIds[i]` on a real write, so repeating the
 * whole call after a lost answer applies each part once. A part that fails is reported as failed rows.
 */
export async function runBulkParts(entity: BulkEntity, body: Omit<BulkBody, 'ids' | 'op_id'>, ids: number[], opIds: string[]): Promise<BulkResult> {
  const out: BulkResult = { total: 0, succeeded: 0, failed: 0, results: [] };
  for (let i = 0; i * BULK_PART < ids.length; i++) {
    const part = ids.slice(i * BULK_PART, (i + 1) * BULK_PART);
    const r = await runBulk(entity, { ...body, ids: part, ...(body.dry_run ? {} : { op_id: opIds[i] }) });
    out.total += r.total;
    out.succeeded += r.succeeded;
    out.failed += r.failed;
    out.results.push(...r.results);
  }
  return out;
}

/**
 * True once the server knows the Excel endpoints. Asked once per session with a route that answers 200
 * (`GET /sanatorium/excel`); 404 is an older server, so no button is drawn. Unknown counts as "not available".
 * The key is outside `sanKeys.all`, so refreshing the lists never asks again.
 */
export function useExcelSupport(enabled = true): boolean {
  const q = useQuery({
    queryKey: ['san-excel-support'],
    enabled,
    staleTime: Infinity,
    gcTime: Infinity,
    retry: false,
    queryFn: async () => (await apiClient.get('sanatorium/excel', { validateStatus: () => true })).status !== 404,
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
