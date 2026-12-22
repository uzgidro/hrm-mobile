import { queryOptions } from '@tanstack/react-query';
import { apiClient } from '@/api/client';
import { appendFile, type UploadFile } from '@/api/formFile';
import { unwrapList } from '@/api/response';
import { EMPLOYEE_DOCUMENTS } from '@/api/urls';
import type { DocumentKind, EmployeeDocument } from '../utils/documents';

export const documentKeys = { list: (employeeId: number) => ['employee-documents', employeeId] as const };

export function employeeDocumentsQuery(employeeId: number) {
  return queryOptions({
    queryKey: documentKeys.list(employeeId),
    queryFn: () => apiClient.get(EMPLOYEE_DOCUMENTS(employeeId)).then((r) => unwrapList<EmployeeDocument>(r.data)),
    // The links are presigned and short-lived.
    staleTime: 60 * 1000,
  });
}

export async function uploadEmployeeDocument(employeeId: number, kind: DocumentKind, file: UploadFile) {
  const fd = new FormData();
  await appendFile(fd, 'file', file);
  fd.append('kind', kind);
  fd.append('title', file.name);
  const r = await apiClient.post<EmployeeDocument>(EMPLOYEE_DOCUMENTS(employeeId), fd, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120_000,
  });
  return r.data;
}
