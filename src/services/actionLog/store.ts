// Where unsent events wait: one file per user (`Paths.document`, as form drafts do; SecureStore
// cannot hold this much) and `localStorage` on the web. Every call swallows its errors: a full
// disk must never reach the screen.
import { Platform } from 'react-native';

const DIR = 'action-log';
const webKey = (userId: number) => `actlog:u${userId}`;

function nativeFile(userId: number) {
  // `require`, not `import()`: see lib/formDraft.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('expo-file-system') as typeof import('expo-file-system');
  const dir = new fs.Directory(fs.Paths.document, DIR);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new fs.File(dir, `u${userId}.json`);
}

export async function readEvents(userId: number): Promise<unknown[]> {
  try {
    let raw: string | null = null;
    if (Platform.OS === 'web') {
      raw = globalThis.localStorage?.getItem(webKey(userId)) ?? null;
    } else {
      const file = nativeFile(userId);
      if (file.exists) raw = await file.text();
    }
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeEvents(userId: number, events: unknown[]): void {
  try {
    if (Platform.OS === 'web') {
      if (events.length) globalThis.localStorage?.setItem(webKey(userId), JSON.stringify(events));
      else globalThis.localStorage?.removeItem(webKey(userId));
      return;
    }
    const file = nativeFile(userId);
    if (events.length) file.write(JSON.stringify(events));
    else if (file.exists) file.delete();
  } catch {
    /* the events stay in memory */
  }
}
