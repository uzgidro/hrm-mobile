import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import type { WorkspaceColumn } from '@/types';
import { Button, Sheet, Text } from '@/ui';
import { useDeleteColumn, useUpdateColumn } from '../api/mutations';
import { Swatches } from './Swatches';

export function ColumnSheet({ column, onClose }: { column: WorkspaceColumn; onClose: () => void }) {
  const { t } = useTranslation();
  const update = useUpdateColumn();
  const remove = useDeleteColumn();
  const [name, setName] = useState(column.name ?? '');
  const [color, setColor] = useState(column.color ?? '');
  const [error, setError] = useState('');

  const save = async () => {
    setError('');
    try {
      await update.mutateAsync({ id: column.id, name: name.trim(), color });
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('errors.saveFailed')));
    }
  };

  const onDelete = async () => {
    const ok = await confirm({
      title: t('projects.columnDeleteTitle'),
      message: t('projects.columnDeleteMessage', { name: column.name ?? '' }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(column.id);
      onClose();
    } catch (e) {
      setError(getApiErrorMessage(e, t('projects.actionError')));
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('projects.editColumn')} scroll>
      <View style={styles.body}>
        <View>
          <FormInput testID="column-name" label={t('projects.columnNamePlaceholder')} value={name} onChangeText={setName} maxLength={100} />
          <Swatches value={color} onChange={setColor} allowNone />
        </View>
        {!!error && <Text variant="caption" tone="danger" testID="column-error">{error}</Text>}
        <Button testID="column-save" full label={t('common.save')} loading={update.isPending} disabled={!name.trim()} onPress={() => void save()} />
        <Button testID="column-delete" full variant="dangerGhost" icon="trash" label={t('projects.columnDeleteTitle')} loading={remove.isPending} onPress={() => void onDelete()} />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({ body: { gap: 12, paddingBottom: 8 } });
