// The microphone behind dictation: one short recording at a time, deleted as soon as it was used.
//
// expo-audio is a NATIVE module (in the binary since 2.1.0) and throws on import where it is missing,
// so it is only required after a check: a build without it simply has no microphone button.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import type { UploadFile } from '@/api/formFile';

type ExpoAudio = typeof import('expo-audio');

const isWeb = Platform.OS === 'web';

export function canRecord(): boolean {
  if (isWeb) return typeof MediaRecorder !== 'undefined' && !!globalThis.navigator?.mediaDevices?.getUserMedia;
  return !!requireOptionalNativeModule('ExpoAudio');
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const audio = (): ExpoAudio => require('expo-audio');

// Mono speech; two minutes are about 1 MB (the server takes 6 MB).
const BIT_RATE = 64_000;
const options = () => {
  const common = { extension: '.m4a', sampleRate: 44_100, numberOfChannels: 1, bitRate: BIT_RATE };
  if (Platform.OS === 'ios') {
    const { AudioQuality, IOSOutputFormat } = audio();
    return { ...common, outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH };
  }
  if (isWeb) return { ...common, mimeType: 'audio/webm', bitsPerSecond: BIT_RATE };
  return { ...common, outputFormat: 'mpeg4', audioEncoder: 'aac' };
};

/** `asked` — the system dialog was just shown: the finger is no longer on the button. */
export type MicPermission = 'granted' | 'asked' | 'denied';

export async function askMicPermission(): Promise<MicPermission> {
  const { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } = audio();
  if ((await getRecordingPermissionsAsync()).granted) return 'granted';
  return (await requestRecordingPermissionsAsync()).granted ? 'asked' : 'denied';
}

export interface Recording {
  /** Ends the recording and lets go of the microphone; null — nothing usable was recorded. */
  stop: () => Promise<UploadFile | null>;
}

export async function startRecording(): Promise<Recording> {
  const a = audio();
  // iOS records only in this mode. Everywhere it is switched back when the recording ends.
  await a.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const M = a.AudioModule as unknown as Record<string, new (o: unknown) => InstanceType<ExpoAudio['AudioModule']['AudioRecorder']>>;
  const Recorder = (isWeb ? M.AudioRecorderWeb : M.AudioRecorder)!;
  const rec = new Recorder(options());
  const letGo = () => {
    if (!isWeb) rec.release();
    return a.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  };
  try {
    await rec.prepareToRecordAsync();
    rec.record();
  } catch (e) {
    await letGo();
    throw e;
  }
  return {
    stop: async () => {
      let uri: string | null = null;
      try {
        await rec.stop();
        uri = rec.uri;
      } catch {
        // Android throws when the recording is too short to hold a single frame.
      }
      await letGo();
      if (!uri) return null;
      return isWeb ? { uri, name: 'speech.webm', mimeType: 'audio/webm' } : { uri, name: 'speech.m4a', mimeType: 'audio/mp4' };
    },
  };
}

/** A patient's data in sound: it must not stay on the phone. */
export async function deleteRecording(file: UploadFile | null): Promise<void> {
  if (!file) return;
  if (isWeb) return URL.revokeObjectURL(file.uri);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system') as typeof import('expo-file-system');
    const f = new File(file.uri);
    if (f.exists) f.delete();
  } catch {
    // The system clears the cache folder itself.
  }
}
