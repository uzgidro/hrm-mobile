import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import type { UploadFile } from '@/api/formFile';

export type ScanSource = 'camera' | 'file';
export type PickedScan = (UploadFile & { size?: number | null }) | 'denied' | null;

const FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** `null` = cancelled, `'denied'` = no camera permission. */
export async function pickScan(source: ScanSource): Promise<PickedScan> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return 'denied';
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    const a = res.canceled ? null : res.assets?.[0];
    if (!a) return null;
    return {
      uri: a.uri,
      name: a.fileName || `scan-${Date.now()}.jpg`,
      mimeType: a.mimeType || 'image/jpeg',
      size: a.fileSize,
      file: a.file,
    };
  }
  const res = await DocumentPicker.getDocumentAsync({ type: FILE_TYPES, multiple: false, copyToCacheDirectory: true });
  const a = res.canceled ? null : res.assets?.[0];
  if (!a) return null;
  return { uri: a.uri, name: a.name, mimeType: a.mimeType, size: a.size, file: a.file };
}
