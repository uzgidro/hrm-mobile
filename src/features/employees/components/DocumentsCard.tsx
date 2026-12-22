// Scans of one employee (web v2 T2 card `DocumentsSection`): list, open, upload from the camera or a file.
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import dayjs from 'dayjs';
import { getApiErrorMessage } from '@/api/errors';
import { pickerBranchesQuery } from '@/lib/useActiveBranch';
import { toast } from '@/lib/toast';
import { useAuthStore } from '@/store/authStore';
import { useTheme } from '@/theme/ThemeProvider';
import { findExecutiveBranchId } from '@/utils/branch';
import { isHR } from '@/utils/roles';
import { isHttpUrl } from '@/utils/safeUrl';
import { Button, Card, Chip, IconButton, Sheet, Skeleton, Text } from '@/ui';
import type { EmployeeFull } from '@/types';
import { documentKeys, employeeDocumentsQuery, uploadEmployeeDocument } from '../api/documents';
import {
  canUploadDocuments, canViewDocuments, DOCUMENT_KINDS, DOCUMENT_MAX_BYTES, fileSize,
  type DocumentKind, type EmployeeDocument,
} from '../utils/documents';
import { pickScan, type ScanSource } from './pickScan';

export function DocumentsCard({ employee }: { employee: EmployeeFull }) {
  const user = useAuthStore((s) => s.user);
  if (!canViewDocuments(user, employee.id)) return null;
  return <Documents employee={employee} />;
}

function Documents({ employee }: { employee: EmployeeFull }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const qc = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const branches = useQuery(pickerBranchesQuery(isHR(user))).data;
  const execId = branches?.length
    ? findExecutiveBranchId(branches.map((b) => ({ id: b.id, name: b.name ?? '' })))
    : null;
  const canUpload = canUploadDocuments(
    user,
    [
      employee.primary_organization_branch_id,
      employee.department?.organization_branch_id,
      ...(employee.organization_branches ?? []).map((b) => b.id),
    ],
    execId,
  );
  const q = useQuery(employeeDocumentsQuery(employee.id));
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<DocumentKind>('passport');
  const [error, setError] = useState('');

  const upload = useMutation({
    mutationFn: (file: Parameters<typeof uploadEmployeeDocument>[2]) => uploadEmployeeDocument(employee.id, kind, file),
    meta: { skipErrorToast: true },
    onSuccess: () => {
      setAdding(false);
      toast.success(t('employees.documents.uploaded'));
      return qc.invalidateQueries({ queryKey: documentKeys.list(employee.id) });
    },
    onError: (e) => setError(getApiErrorMessage(e, t('errors.actionFailed'))),
  });

  const add = async (source: ScanSource) => {
    setError('');
    try {
      const picked = await pickScan(source);
      if (!picked) return;
      if (picked === 'denied') return setError(t('employees.documents.cameraDenied'));
      if ((picked.size ?? 0) > DOCUMENT_MAX_BYTES) return setError(t('errors.file_too_large'));
      upload.mutate(picked);
    } catch {
      setError(t('employees.documents.pickFailed'));
    }
  };

  const open = (d: EmployeeDocument) => {
    if (isHttpUrl(d.url)) void Linking.openURL(d.url).catch(() => toast.error(t('employees.documents.openFailed')));
    else toast.error(t('employees.documents.openFailed'));
  };

  const kindLabel = (k: string) =>
    t(`employees.documents.kind.${(DOCUMENT_KINDS as readonly string[]).includes(k) ? k : 'other'}`);

  return (
    <Card title={t('employees.documents.title')} icon="doc" style={styles.card} testID="documents-card">
      {q.isLoading ? (
        <Skeleton height={14} />
      ) : q.isError ? (
        <View style={styles.gap}>
          <Text variant="label" tone="danger">{getApiErrorMessage(q.error, t('errors.refreshFailed'))}</Text>
          <Button label={t('common.retry')} variant="soft" onPress={() => void q.refetch()} />
        </View>
      ) : (q.data?.length ?? 0) === 0 ? (
        <Text variant="label" tone="muted">{t('employees.documents.empty')}</Text>
      ) : (
        q.data!.map((d) => (
          <View key={d.id} style={[styles.row, { borderColor: c.border }]}>
            <View style={styles.rowText}>
              <Text variant="label" numberOfLines={2}>{d.title || d.original_name || kindLabel(d.kind)}</Text>
              <Text variant="caption" tone="muted">
                {[kindLabel(d.kind), d.uploaded_at ? dayjs(d.uploaded_at).format('DD.MM.YYYY') : '', fileSize(d.size_bytes)]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            {!!d.url && (
              <IconButton
                testID={`document-open-${d.id}`}
                icon="eye"
                accessibilityLabel={`${t('employees.documents.open')} ${d.title || d.original_name || ''}`.trim()}
                onPress={() => open(d)}
              />
            )}
          </View>
        ))
      )}
      {canUpload && (
        <Button
          testID="document-add"
          label={t('employees.documents.add')}
          icon="plus"
          variant="soft"
          onPress={() => { setError(''); setAdding(true); }}
          style={styles.add}
        />
      )}
      {adding && (
        <Sheet visible onClose={() => { if (!upload.isPending) setAdding(false); }} title={t('employees.documents.add')} scroll>
          <View style={styles.gap}>
            <View style={styles.chips}>
              {DOCUMENT_KINDS.map((k) => (
                <Chip key={k} testID={`document-kind-${k}`} label={kindLabel(k)} selected={kind === k} onPress={() => setKind(k)} />
              ))}
            </View>
            <Text variant="caption" tone="muted">{t('employees.documents.hint')}</Text>
            {!!error && <Text variant="label" tone="danger" accessibilityRole="alert">{error}</Text>}
            <Button
              testID="document-camera"
              label={t('employees.documents.takePhoto')}
              icon="camera"
              onPress={() => void add('camera')}
              loading={upload.isPending}
              full
            />
            <Button
              testID="document-file"
              label={t('employees.documents.chooseFile')}
              icon="folder"
              variant="soft"
              onPress={() => void add('file')}
              disabled={upload.isPending}
              full
            />
          </View>
        </Sheet>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: 12 },
  gap: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, gap: 2 },
  add: { marginTop: 10 },
});
