import { Clipboard } from 'react-native';

// React Native's core clipboard: deprecated, but the only one in the binary (no new native module
// over the air). react-native-web implements it too.
export function copyText(text: string): boolean {
  try {
    Clipboard.setString(text);
    return true;
  } catch {
    return false;
  }
}
