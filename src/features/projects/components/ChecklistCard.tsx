import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { Icon } from '@/components/Icon';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import { radii } from '@/theme/tokens';
import type { ChecklistItem, WorkspaceCardFull } from '@/types';
import { Button, Card, IconButton, ProgressBar, Sheet, Text } from '@/ui';
import {
  useAddChecklistItem,
  useDeleteChecklistItem,
  useRenameChecklistItem,
  useTickChecklistItem,
} from '../api/mutations';
import { checklistProgress } from '../boardRules';

export function ChecklistCard({ card, canWork }: { card: WorkspaceCardFull; canWork: boolean }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const add = useAddChecklistItem(card.id);
  const tick = useTickChecklistItem(card.id);
  const rename = useRenameChecklistItem();
  const remove = useDeleteChecklistItem();
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<{ id: number; title: string } | null>(null);
  const items = card.checklist ?? [];
  const { done, total, ratio } = checklistProgress(items);
  if (!canWork && total === 0) return null;

  const fail = (e: unknown) => toast.error(getApiErrorMessage(e, t('projects.actionError')));

  const submit = async () => {
    if (!draft.trim() || add.isPending) return;
    try {
      await add.mutateAsync(draft);
      setDraft('');
    } catch (e) {
      fail(e);
    }
  };

  const saveName = async () => {
    if (!editing?.title.trim()) return;
    try {
      await rename.mutateAsync(editing);
      setEditing(null);
    } catch (e) {
      fail(e);
    }
  };

  const onDelete = async (item: ChecklistItem) => {
    const ok = await confirm({
      title: t('projects.itemDeleteTitle'),
      message: t('projects.removeMessage', { name: item.title ?? '' }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (ok) remove.mutate(item.id, { onError: fail });
  };

  return (
    <Card title={total ? t('projects.checklistCount', { done, total }) : t('projects.checklist')} icon="checklist">
      {total > 0 && <ProgressBar value={ratio} color={done === total ? c.successMark : undefined} />}
      {items.map((item) => (
        <View key={item.id} style={styles.row}>
          <Pressable
            testID={`check-${item.id}`}
            disabled={!canWork}
            accessibilityRole="checkbox"
            accessibilityLabel={item.title ?? ''}
            accessibilityState={{ checked: !!item.is_done, disabled: !canWork }}
            onPress={() => tick.mutate({ id: item.id, done: !item.is_done }, { onError: fail })}
            style={styles.tick}
          >
            <View style={[styles.box, { borderColor: item.is_done ? c.brand : c.borderStrong }, item.is_done && { backgroundColor: c.brand }]}>
              {item.is_done && <Icon name="check" size={14} color={c.fgOnBrand} />}
            </View>
            <Text variant="body" tone={item.is_done ? 'subtle' : 'fg'} style={[styles.flex, item.is_done && styles.struck]}>
              {item.title ?? ''}
            </Text>
          </Pressable>
          {canWork && (
            <>
              <IconButton testID={`check-edit-${item.id}`} icon="edit" accessibilityLabel={t('projects.renameItem')} onPress={() => setEditing({ id: item.id, title: item.title ?? '' })} />
              <IconButton testID={`check-delete-${item.id}`} icon="trash" accessibilityLabel={t('projects.itemDeleteTitle')} onPress={() => void onDelete(item)} />
            </>
          )}
        </View>
      ))}
      {canWork && (
        <View style={styles.add}>
          <FormInput testID="check-new" label={t('projects.newItem')} value={draft} onChangeText={setDraft} maxLength={500} />
          <Button testID="check-add" style={styles.addButton} variant="soft" size="sm" icon="plus" label={t('projects.addItem')} loading={add.isPending} disabled={!draft.trim()} onPress={() => void submit()} />
        </View>
      )}
      {editing && (
        <Sheet visible onClose={() => setEditing(null)} title={t('projects.renameItem')}>
          <FormInput
            testID="check-rename"
            label={t('projects.newItem')}
            value={editing.title}
            maxLength={500}
            onChangeText={(title) => setEditing({ id: editing.id, title })}
          />
          <Button testID="check-rename-save" full label={t('common.save')} loading={rename.isPending} disabled={!editing.title.trim()} onPress={() => void saveName()} />
        </Sheet>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  tick: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  box: { width: 22, height: 22, borderRadius: radii.sm, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  struck: { textDecorationLine: 'line-through' },
  add: { marginTop: 8 },
  addButton: { alignSelf: 'flex-start' },
});
