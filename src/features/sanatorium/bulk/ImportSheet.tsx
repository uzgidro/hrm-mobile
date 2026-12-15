// Excel import (web `ImportDialog`): pick the filled file, see a preview with counters and old -> new values,
// optionally only the rows with errors, then save. One bad row never blocks the good ones.
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useTranslation } from 'react-i18next';
import type { UploadFile } from '@/api/formFile';
import { toast } from '@/lib/toast';
import { Badge, Button, Card, Chip, Sheet, Text } from '@/ui';
import { sanErrorInfo } from '../utils/sanatorium';
import { bulkErrorText, commitImport, downloadExport, isLostAnswer, isStillRunning, newOpId, previewImport, useRefreshSan } from './api';
import type { ExportParams } from './api';
import type { BulkEntity, ImportPreview, ImportResult, ImportRowStatus } from './types';

const XLSX_TYPES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'application/octet-stream',
];
const PAGE = 60;
const TONE: Record<ImportRowStatus, 'success' | 'info' | 'neutral' | 'warning' | 'danger'> = { new: 'success', update: 'info', unchanged: 'neutral', exists: 'warning', error: 'danger' };
const ORDER: Record<ImportRowStatus, number> = { error: 0, update: 1, new: 2, exists: 3, unchanged: 4 };

export function ImportSheet({ entity, filter = {}, onClose }: { entity: BulkEntity; filter?: ExportParams; onClose: () => void }) {
  const { t } = useTranslation();
  const refresh = useRefreshSan();
  const [file, setFile] = useState<UploadFile | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [busy, setBusy] = useState<'preview' | 'commit' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [shown, setShown] = useState(PAGE);
  // Made once per opened preview: repeating the commit after a lost answer applies it once.
  const [opId, setOpId] = useState(newOpId);
  const [lost, setLost] = useState(false);
  const [running, setRunning] = useState(false);

  const fail = (e: unknown) => setError(sanErrorInfo(e).code === 'file_changed' ? t('sanBulk.import.fileChanged') : bulkErrorText(e, t('sanBulk.import.fail')));

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: XLSX_TYPES, multiple: false, copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    const a = res.assets[0];
    const f: UploadFile = { uri: a.uri, name: a.name, mimeType: a.mimeType ?? undefined, file: a.file ?? null };
    setFile(f);
    setPreview(null);
    setResult(null);
    setError(null);
    setLost(false);
    setOpId(newOpId());
    setShown(PAGE);
    setBusy('preview');
    try {
      setPreview(await previewImport(entity, f));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const commit = async () => {
    if (!file || !preview) return;
    setBusy('commit');
    setError(null);
    try {
      const r = await commitImport(entity, file, preview.file_hash, opId);
      setLost(false);
      setResult(r);
      refresh();
      toast.success(t('sanBulk.import.done', { created: r.created, updated: r.updated }));
    } catch (e) {
      if (isLostAnswer(e) || isStillRunning(e)) {
        setLost(true);
        setRunning(isStillRunning(e));
      } else fail(e);
    } finally {
      setBusy(null);
    }
  };

  const writable = preview ? preview.new + preview.update : 0;
  // Mistakes and changes come first: in a whole list most rows are unchanged.
  const rows = (preview?.rows ?? []).filter((r) => (onlyErrors ? r.status === 'error' : true)).sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.row - b.row);
  // The reason the save button is off is printed under it.
  const reason = !preview ? t('sanBulk.import.pickFirst') : writable === 0 ? t('sanBulk.import.nothingToSave') : null;

  return (
    <Sheet visible onClose={onClose} title={t('sanBulk.import.title')} scroll>
      <View style={styles.body} testID="bulk-import-sheet">
        {!result && (
          <>
            <Text variant="caption" tone="muted">{t('sanBulk.import.intro')}</Text>
            <Button testID="bulk-import-pick" label={file ? t('sanBulk.import.change') : t('sanBulk.import.pick')} icon="arrowUp" variant="soft" full disabled={busy !== null} onPress={() => void pick()} />
            {file && <Text variant="caption" tone="subtle" numberOfLines={1}>{file.name}</Text>}
            {busy === 'preview' && <Text variant="caption">{t('sanBulk.import.checking')}</Text>}
          </>
        )}
        {!!error && <Text variant="caption" tone="danger" testID="bulk-import-error">{error}</Text>}
        {lost && !result && (
          <View style={styles.body} testID="bulk-import-lost">
            <Text variant="caption" tone="danger">{t(running ? 'sanBulk.running' : 'sanBulk.lost')}</Text>
            <Button testID="bulk-import-repeat" label={t('sanBulk.repeat')} variant="soft" full loading={busy === 'commit'} onPress={() => void commit()} />
          </View>
        )}
        {preview && !result && (
          <>
            <View style={styles.pair} testID="bulk-import-counts">
              <Badge label={`${t('sanBulk.import.new')}: ${preview.new}`} tone="success" />
              <Badge label={`${t('sanBulk.import.update')}: ${preview.update}`} tone="info" />
              <Badge label={`${t('sanBulk.import.unchanged')}: ${preview.unchanged}`} tone="neutral" />
              {preview.exists > 0 && <Badge label={`${t('sanBulk.import.exists')}: ${preview.exists}`} tone="warning" />}
              {preview.with_errors > 0 && <Badge label={`${t('sanBulk.import.errors')}: ${preview.with_errors}`} tone="danger" />}
            </View>
            {preview.rows.some((r) => r.errors.some((x) => x.code === 'row_changed')) && (
              <View style={styles.body} testID="bulk-import-stale">
                <Text variant="caption" tone="danger">{t('sanBulk.import.stale')}</Text>
                <Button testID="bulk-import-fresh" label={t('sanBulk.import.fresh')} icon="arrowDown" variant="soft" full onPress={() => void downloadExport(entity, filter).then((r) => r === 'saved' && toast.success(t('sanBulk.saved'))).catch((e) => toast.error(bulkErrorText(e, t('sanBulk.fileFail'))))} />
              </View>
            )}
            {preview.ignored_columns.length > 0 && <Text variant="caption" tone="muted">{t('sanBulk.import.ignored', { list: preview.ignored_columns.join(', ') })}</Text>}
            {preview.with_errors > 0 && <Chip testID="bulk-import-only-errors" label={t('sanBulk.import.onlyErrors')} selected={onlyErrors} onPress={() => { setOnlyErrors((v) => !v); setShown(PAGE); }} />}
            {rows.slice(0, shown).map((r) => (
              <Card key={r.row} testID={`bulk-import-row-${r.row}`}>
                <View style={styles.pair}>
                  <Badge label={t(`sanBulk.import.st.${r.status}`)} tone={TONE[r.status]} />
                  <Text variant="label" style={styles.flex}>{`${t('sanBulk.import.row', { row: r.row })} · ${r.title}`}</Text>
                </View>
                {r.changes.map((c) => (
                  <Text key={c.key} variant="caption" tone="muted">{`${c.label}: ${c.old ?? '—'} → ${c.new ?? '—'}`}</Text>
                ))}
                {!!r.message && r.errors.length === 0 && <Text variant="caption" tone="muted">{r.message}</Text>}
                {r.errors.map((e, i) => (
                  <Text key={i} variant="caption" tone="danger">{e.message}</Text>
                ))}
              </Card>
            ))}
            {rows.length > shown && <Button testID="bulk-import-more" label={`${t('sanatorium.showMore')} (${shown}/${rows.length})`} variant="soft" full onPress={() => setShown((n) => n + PAGE)} />}
            <Button testID="bulk-import-confirm" label={t('sanBulk.import.confirm', { count: writable })} icon="check" full disabled={!!reason || lost} loading={busy === 'commit'} onPress={() => void commit()} />
            {!!reason && <Text variant="caption" tone="muted" testID="bulk-import-reason">{reason}</Text>}
          </>
        )}
        {!preview && !busy && !result && <Text variant="caption" tone="muted" testID="bulk-import-reason">{reason}</Text>}
        {result && (
          <View style={styles.body} testID="bulk-import-result">
            <View style={styles.pair}>
              <Badge label={`${t('sanBulk.import.created')}: ${result.created}`} tone="success" />
              <Badge label={`${t('sanBulk.import.updated')}: ${result.updated}`} tone="info" />
              <Badge label={`${t('sanBulk.import.skipped')}: ${result.skipped}`} tone="neutral" />
              {result.failed.length > 0 && <Badge label={`${t('sanBulk.import.errors')}: ${result.failed.length}`} tone="danger" />}
            </View>
            {result.failed.map((f) => (
              <Text key={f.row} variant="caption" tone="danger">{`${t('sanBulk.import.row', { row: f.row })} · ${f.title}: ${f.message}`}</Text>
            ))}
            <Button testID="bulk-import-close" label={t('common.close')} full onPress={onClose} />
          </View>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 8 },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' },
  flex: { flex: 1 },
});
