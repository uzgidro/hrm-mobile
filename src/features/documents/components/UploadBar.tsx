// «Upload file» / «Take photo» and the progress of each file (web uploads panel).
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from '@/lib/documentPicker';
import * as ImagePicker from '@/lib/imagePicker';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { getApiErrorMessage } from '@/api/errors';
import type { UploadFile } from '@/api/formFile';
import { toast } from '@/lib/toast';
import type { DocumentFolder } from '@/types';
import { Button, IconButton, ProgressBar, Text } from '@/ui';
import { uploadFile } from '../api/mutations';
import { documentKeys } from '../api/queries';

interface Item {
  key: string;
  name: string;
  progress: number;
  error?: string;
}

export function UploadBar({ folder }: { folder: DocumentFolder | null }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);

  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));

  // One after another; a failed file stays in the list with its reason.
  const upload = async (files: UploadFile[]) => {
    const stamp = Date.now();
    const queued = files.map((f, i) => ({ key: `${stamp}-${i}`, name: f.name, progress: 0 }));
    setItems(queued);
    setBusy(true);
    let failed = 0;
    for (const [i, file] of files.entries()) {
      const { key } = queued[i];
      try {
        await uploadFile(file, folder, (progress) => patch(key, { progress }));
        setItems((xs) => xs.filter((x) => x.key !== key));
      } catch (e) {
        failed++;
        patch(key, { error: getApiErrorMessage(e, t('documents.uploadError')) });
      }
      await qc.invalidateQueries({ queryKey: documentKeys.all });
    }
    setBusy(false);
    if (!failed) toast.success(t('documents.uploaded'));
  };

  const pickFiles = async () => {
    const res = await DocumentPicker.getDocumentAsync({ multiple: true, copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.length) return;
    await upload(res.assets.map((a) => ({ uri: a.uri, name: a.name, mimeType: a.mimeType, file: a.file })));
  };

  const takePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return toast.error(t('documents.cameraDenied'));
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    const a = res.canceled ? undefined : res.assets?.[0];
    if (!a) return;
    const name = a.fileName || `IMG_${dayjs().format('YYYYMMDD_HHmmss')}.jpg`;
    await upload([{ uri: a.uri, name, mimeType: a.mimeType ?? 'image/jpeg', file: a.file }]);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.buttons}>
        <Button label={t('documents.upload')} icon="plus" loading={busy} onPress={() => void pickFiles()} testID="documents-upload" />
        <Button label={t('documents.takePhoto')} variant="soft" disabled={busy} onPress={() => void takePhoto()} testID="documents-photo" />
      </View>
      {items.map((item) => (
        <View key={item.key} style={styles.item}>
          <View style={styles.flex}>
            <Text variant="caption" numberOfLines={1}>
              {item.name}
            </Text>
            {item.error ? (
              <Text variant="caption" tone="danger">
                {item.error}
              </Text>
            ) : (
              <ProgressBar value={item.progress} testID="upload-progress" />
            )}
          </View>
          {!!item.error && (
            <IconButton
              icon="close"
              accessibilityLabel={t('common.close')}
              onPress={() => setItems((xs) => xs.filter((x) => x.key !== item.key))}
            />
          )}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1, gap: 4 },
});
