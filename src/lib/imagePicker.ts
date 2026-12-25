// `expo-image-picker` that journals what was picked (FILE_PICK). Screens import this, not the
// library; a test holds them to it.
import * as Real from 'expo-image-picker';
import { trackFiles, whilePicking } from '@/services/actionLog/events';

// The local functions below deliberately take the library's names over.
/* eslint-disable import/export */
export * from 'expo-image-picker';

async function journalled(open: () => Promise<Real.ImagePickerResult>): Promise<Real.ImagePickerResult> {
  const result = await whilePicking(open);
  if (result && !result.canceled) {
    trackFiles((result.assets ?? []).map((a) => ({ name: a.fileName, size: a.fileSize })));
  }
  return result;
}

export const launchImageLibraryAsync: typeof Real.launchImageLibraryAsync = (...args) =>
  journalled(() => Real.launchImageLibraryAsync(...args));

export const launchCameraAsync: typeof Real.launchCameraAsync = (...args) =>
  journalled(() => Real.launchCameraAsync(...args));
