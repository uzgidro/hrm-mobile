import { Clipboard } from 'react-native';
import { trackCopy } from '@/services/actionLog/events';

// React Native's core clipboard: deprecated, but the only one in the binary (no new native module
// over the air). react-native-web implements it too.
/** `secret`: not even the length goes to the journal. */
export function copyText(text: string, { secret = false }: { secret?: boolean } = {}): boolean {
  try {
    Clipboard.setString(text);
    trackCopy(secret ? undefined : text.length);
    return true;
  } catch {
    return false;
  }
}
