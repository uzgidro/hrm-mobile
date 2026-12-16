// One toolbar for every list: «Excel» (export / template / import), «Select» (opens selection mode),
// and in selection mode the count, «select all», «edit selected» and (rooms) «add many rooms».
// Drawn only for a writer, and only when the server knows the endpoints (an older server shows nothing).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { toast } from '@/lib/toast';
import { Button, Sheet, Text } from '@/ui';
import { useSanWrite } from '../components/common';
import { sanErrorMessage } from '../utils/sanatorium';
import { BulkRoomsSheet } from './BulkRoomsSheet';
import { GridEditor } from './GridEditor';
import { ImportSheet } from './ImportSheet';
import { MAX_GRID_ROWS, bulkErrorText, downloadExport, downloadTemplate, loadGrid, useExcelSupport, type ExportParams } from './api';
import { EXPORT_ONLY, canBulkEdit } from './fields';
import type { GridRows } from './grid';
import type { Selection } from './useSelection';
import type { BulkEntity } from './types';

type Props = {
  entity: BulkEntity;
  /** Selection of the screen's rows; leave out for a list without bulk edit. */
  sel?: Selection;
  /** Every id on screen (for «select all»). */
  allIds?: number[];
  /** The filters of the screen: the export follows them. */
  filter?: ExportParams;
  /** False for roles that only read (chairman) — the whole toolbar is hidden. */
  enabled?: boolean;
  /** Ids left by a filter the screen applies itself (null = no such filter): the export is narrowed to them. */
  exportIds?: number[] | null;
  /** An extra button when the screen has its own selection action (e.g. the bookings check-in). */
  extra?: React.ReactNode;
};

/** True when the toolbar is drawn: a writer on a server that knows the Excel endpoints. */
export function useBulkAvailable(enabled = true): boolean {
  const write = useSanWrite('registrar');
  return useExcelSupport(enabled && write) && enabled && write;
}

export function BulkToolbar({ entity, sel, allIds = [], filter = {}, enabled = true, extra, exportIds = null }: Props) {
  const { t } = useTranslation();
  const write = useSanWrite('registrar');
  const supported = useExcelSupport(enabled && write);
  const [menu, setMenu] = useState(false);
  const [importing, setImporting] = useState(false);
  const [grid, setGrid] = useState<GridRows | null>(null);
  const [loading, setLoading] = useState(false);
  const [many, setMany] = useState(false);
  if (!enabled || !write || !supported) return null;
  const editable = !!sel && canBulkEdit(entity);
  const edit = async (ids: number[]) => {
    if (ids.length > MAX_GRID_ROWS) return toast.info(t('sanBulk.grid.tooMany', { count: MAX_GRID_ROWS }));
    setLoading(true);
    try {
      const data = await loadGrid(entity, ids);
      if (data.rows.length > 0) setGrid(data);
      else toast.info(t('sanBulk.grid.gone'));
    } catch (e) {
      toast.error(bulkErrorText(e, t('errors.generic')));
    } finally {
      setLoading(false);
    }
  };
  return (
    <View style={styles.wrap} testID="bulk-toolbar">
      <View style={styles.row}>
        <Button testID="excel-open" label={t('sanBulk.excel')} icon="arrowDown" size="sm" variant="soft" onPress={() => setMenu(true)} />
        {editable && !sel.on && <Button testID="bulk-select" label={t('sanBulk.select')} icon="checklist" size="sm" variant="soft" onPress={sel.start} />}
        {entity === 'rooms' && <Button testID="bulk-rooms-open" label={t('sanBulk.rooms.open')} icon="plus" size="sm" variant="soft" onPress={() => setMany(true)} />}
      </View>
      {editable && sel.on && (
        <View style={styles.sel} testID="bulk-bar">
          <View style={styles.row}>
            <Text variant="label" testID="bulk-count">{t('sanBulk.selected', { count: sel.count })}</Text>
            <Button testID="bulk-all" label={t('sanBulk.selectAll')} variant="link" size="sm" onPress={() => sel.setAll(allIds)} />
            <Button testID="bulk-cancel" label={t('common.cancel')} variant="link" size="sm" onPress={sel.stop} />
          </View>
          <Button testID="bulk-edit" label={t('sanBulk.editSelected', { count: sel.count })} icon="edit" full disabled={sel.count === 0} loading={loading} onPress={() => void edit(sel.ids)} />
          {sel.count === 0 && <Text variant="caption" tone="muted" testID="bulk-edit-reason">{t('sanBulk.pickRows')}</Text>}
          {extra}
        </View>
      )}
      {menu && (
        <ExcelMenu
          entity={entity}
          filter={filter}
          selected={sel?.on ? sel.ids : []}
          scoped={exportIds}
          onClose={() => setMenu(false)}
          onImport={() => {
            setMenu(false);
            setImporting(true);
          }}
        />
      )}
      {importing && <ImportSheet entity={entity} filter={filter} onClose={() => setImporting(false)} />}
      {grid && sel && <GridEditor entity={entity} data={grid} onClose={() => setGrid(null)} onSaved={() => { setGrid(null); sel.stop(); }} />}
      {many && <BulkRoomsSheet onClose={() => setMany(false)} />}
    </View>
  );
}

function ExcelMenu({ entity, filter, selected, scoped, onClose, onImport }: { entity: BulkEntity; filter: ExportParams; selected: number[]; scoped: number[] | null; onClose: () => void; onImport: () => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, job: () => Promise<'saved' | 'cancelled'>) => {
    setBusy(key);
    try {
      if ((await job()) === 'saved') toast.success(t('sanBulk.saved'));
    } catch (e) {
      toast.error(sanErrorMessage(e, t('sanBulk.fileFail')));
    } finally {
      setBusy(null);
    }
  };
  return (
    <Sheet visible onClose={onClose} title={t('sanBulk.excel')}>
      <View style={styles.menu} testID="excel-menu">
        <Text variant="caption" tone="muted">{t('sanBulk.menuIntro')}</Text>
        <Button testID="excel-export" label={t('sanBulk.export')} icon="arrowDown" full loading={busy === 'export'} disabled={busy !== null} onPress={() => {
          // A filter the screen applies itself is sent as ids; an empty result is not exported at all.
          if (scoped && scoped.length === 0) return toast.info(t('sanBulk.emptyList'));
          void run('export', () => downloadExport(entity, filter, scoped ?? undefined));
        }} />
        {selected.length > 0 && (
          <Button testID="excel-export-selected" label={t('sanBulk.exportSelected', { count: selected.length })} icon="arrowDown" variant="soft" full loading={busy === 'sel'} disabled={busy !== null} onPress={() => void run('sel', () => downloadExport(entity, filter, selected))} />
        )}
        {!EXPORT_ONLY.includes(entity) && (
          <>
            <Button testID="excel-template" label={t('sanBulk.template')} icon="arrowDown" variant="soft" full loading={busy === 'tpl'} disabled={busy !== null} onPress={() => void run('tpl', () => downloadTemplate(entity))} />
            <Button testID="excel-import" label={t('sanBulk.import.open')} icon="arrowUp" variant="soft" full disabled={busy !== null} onPress={onImport} />
          </>
        )}
        {busy !== null && <Text variant="caption" tone="muted">{t('sanBulk.preparing')}</Text>}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8, marginVertical: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  sel: { gap: 8 },
  menu: { gap: 10, paddingBottom: 8 },
});
