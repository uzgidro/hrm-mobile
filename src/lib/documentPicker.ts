// `expo-document-picker` that journals what was picked (FILE_PICK). Screens import this, not the
// library; a test holds them to it.
import * as Real from 'expo-document-picker';
import { trackFiles, whilePicking } from '@/services/actionLog/events';

// The local function below deliberately takes the library's name over.
/* eslint-disable import/export */
export * from 'expo-document-picker';

export const getDocumentAsync: typeof Real.getDocumentAsync = async (...args) => {
  const result = await whilePicking(() => Real.getDocumentAsync(...args));
  if (result && !result.canceled) trackFiles(result.assets ?? []);
  return result;
};
