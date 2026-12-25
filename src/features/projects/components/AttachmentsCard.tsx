import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as DocumentPicker from '@/lib/documentPicker';
import * as ImagePicker from '@/lib/imagePicker';
import { getApiErrorMessage } from '@/api/errors';
import type { UploadFile } from '@/api/formFile';
import { Icon } from '@/components/Icon';
import { confirm } from '@/lib/confirm';
import { toast } from '@/lib/toast';
import { useTheme } from '@/theme/ThemeProvider';
import type { CardAttachment, WorkspaceCardFull } from '@/types';
import { Button, Card, IconButton, ProgressBar, Text } from '@/ui';
import { isHttpUrl } from '@/utils/safeUrl';
import { useDeleteAttachment, useUploadAttachment } from '../api/mutations';
import { MAX_ATTACHMENT_BYTES } from '../boardRules';

export function AttachmentsCard({ card, canWork }: { card: WorkspaceCardFull; canWork: boolean }) {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const upload = useUploadAttachment(card.id);
  const remove = useDeleteAttachment();
  const [progress, setProgress] = useState(0);
  const files = card.attachments ?? [];

  const send = async (file: UploadFile, size?: number) => {
    if (size != null && size > MAX_ATTACHMENT_BYTES) {
      toast.error(t('projects.fileTooLarge'));
      return;
    }
    setProgress(0);
    try {
      await upload.mutateAsync({ file, onProgress: setProgress });
      toast.success(t('projects.fileAdded'));
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('projects.uploadError')));
    }
  };

  const pickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true });
      const a = res.canceled ? null : res.assets?.[0];
      if (a) await send({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file }, a.size);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('projects.uploadError')));
    }
  };

  const takePhoto = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        toast.error(t('projects.cameraDenied'));
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 0.7 });
      const a = res.canceled ? null : res.assets?.[0];
      if (!a) return;
      const name = a.fileName || a.uri.split('/').pop() || 'photo.jpg';
      await send({ uri: a.uri, name, mimeType: a.mimeType ?? 'image/jpeg', file: a.file }, a.fileSize);
    } catch (e) {
      toast.error(getApiErrorMessage(e, t('projects.uploadError')));
    }
  };

  const open = (a: CardAttachment) => {
    const fail = () => toast.error(t('projects.fileOpenError'));
    if (isHttpUrl(a.attachment_path)) Linking.openURL(a.attachment_path.trim()).catch(fail);
    else fail();
  };

  const onDelete = async (a: CardAttachment) => {
    const ok = await confirm({
      title: t('projects.fileDeleteTitle'),
      message: t('projects.removeMessage', { name: a.original_filename ?? t('projects.fileFallback') }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
      icon: 'trash',
      destructive: true,
    });
    if (ok && a.id != null) {
      remove.mutate(a.id, { onError: (e) => toast.error(getApiErrorMessage(e, t('projects.actionError'))) });
    }
  };

  return (
    <Card title={t('projects.attachmentsTitle')} icon="folder">
      {files.length === 0 && <Text variant="body" tone="subtle">{t('projects.attachmentsEmpty')}</Text>}
      {files.map((a) => (
        <View key={a.id} style={styles.row}>
          <Pressable
            testID={`file-${a.id}`}
            accessibilityRole="link"
            accessibilityLabel={a.original_filename ?? t('projects.fileFallback')}
            onPress={() => open(a)}
            style={styles.name}
          >
            <Icon name="doc" size={18} color={c.drop} />
            <Text variant="label" tone="link" numberOfLines={2} style={styles.flex}>
              {a.original_filename ?? t('projects.fileFallback')}
            </Text>
          </Pressable>
          {canWork && (
            <IconButton testID={`file-delete-${a.id}`} icon="trash" accessibilityLabel={t('projects.fileDeleteTitle')} onPress={() => void onDelete(a)} />
          )}
        </View>
      ))}
      {canWork && (
        <View style={styles.actions}>
          {upload.isPending ? (
            <View style={styles.progress}>
              <Text variant="caption" tone="muted">{t('projects.uploading', { percent: Math.round(progress * 100) })}</Text>
              <ProgressBar value={progress} />
            </View>
          ) : (
            <>
              <Button testID="file-camera" variant="soft" size="md" icon="camera" label={t('projects.camera')} onPress={() => void takePhoto()} />
              <Button testID="file-pick" variant="soft" size="md" icon="plus" label={t('projects.chooseFile')} onPress={() => void pickFile()} />
              <Text variant="caption" tone="subtle" style={styles.limit}>{t('projects.fileLimit')}</Text>
            </>
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flexShrink: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  progress: { flex: 1, gap: 4 },
  limit: { width: '100%' },
});
