// Actions of one file or folder: rename, share link (files), delete.
import React, { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import { FormInput } from '@/components/FormInput';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { Button, Sheet } from '@/ui';
import { createShareLink, deleteFile, deleteFolder, renameFile, renameFolder, useDocumentWrite } from '../api/mutations';
import { keepExtension } from '../permissions';

export interface ActionTarget {
  kind: 'file' | 'folder';
  id: number;
  name: string;
  rename: boolean;
  remove: boolean;
  share: boolean;
}

/** The system share sheet; a browser without it gets the link on the clipboard. */
async function handOver(url: string, copied: string) {
  const nav = Platform.OS === 'web' ? (globalThis.navigator as Navigator | undefined) : undefined;
  if (nav && !nav.share) {
    await nav.clipboard?.writeText(url);
    toast.success(copied);
    return;
  }
  await Share.share({ message: url });
}

export function ItemActionsSheet({ target, onClose }: { target: ActionTarget; onClose: () => void }) {
  const { t } = useTranslation();
  const write = useDocumentWrite();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(target.name);
  const isFile = target.kind === 'file';

  const fail = (e: unknown) => toast.error(getApiErrorMessage(e, t('documents.actionError')));

  const save = async () => {
    const next = isFile ? keepExtension(name, target.name) : name.trim();
    if (!next) return;
    try {
      await write.mutateAsync(() => (isFile ? renameFile(target.id, next) : renameFolder(target.id, next)));
      toast.success(t('documents.renamed'));
      onClose();
    } catch (e) {
      fail(e);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t(isFile ? 'documents.deleteFile' : 'documents.deleteFolder'),
      message: t(isFile ? 'documents.deleteFileConfirm' : 'documents.deleteFolderConfirm', { name: target.name }),
      confirmLabel: t('documents.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (!ok) return;
    try {
      await write.mutateAsync(() => (isFile ? deleteFile(target.id) : deleteFolder(target.id)));
      toast.success(t('documents.deleted'));
      onClose();
    } catch (e) {
      fail(e);
    }
  };

  // Anyone signed in who has the link can open the file, so ask first.
  const share = async () => {
    const ok = await confirm({
      title: t('documents.shareLink'),
      message: t('documents.shareLinkConfirm', { name: target.name }),
      confirmLabel: t('documents.shareLink'),
      cancelLabel: t('common.cancel'),
    });
    if (!ok) return;
    try {
      const url = await write.mutateAsync(() => createShareLink(target.id));
      onClose();
      await handOver(url as string, t('documents.linkCopied'));
    } catch (e) {
      fail(e);
    }
  };

  return (
    <Sheet scroll visible onClose={onClose} title={target.name}>
      <View style={styles.body}>
        {renaming ? (
          <>
            <FormInput label={t('documents.newName')} value={name} onChangeText={setName} />
            <Button
              label={t('documents.saveName')}
              loading={write.isPending}
              disabled={!name.trim()}
              onPress={() => void save()}
              full
              testID="documents-save-name"
            />
            <Button label={t('common.cancel')} variant="neutral" onPress={() => setRenaming(false)} />
          </>
        ) : (
          <>
            {target.share && (
              <Button label={t('documents.shareLink')} variant="soft" disabled={write.isPending} onPress={() => void share()} full />
            )}
            {target.rename && <Button label={t('documents.rename')} icon="edit" variant="soft" onPress={() => setRenaming(true)} full />}
            {target.remove && (
              <Button label={t('documents.delete')} icon="trash" variant="dangerGhost" loading={write.isPending} onPress={() => void remove()} full />
            )}
          </>
        )}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: 10, paddingBottom: 4 },
});
