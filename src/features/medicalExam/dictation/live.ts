// Live dictation (port of v2 `dictation/live.ts`): the words appear in the field while the doctor speaks.
//
// The microphone is read as 16 kHz mono 16-bit PCM and sent in 100 ms frames over `/ws/dictation`; the
// server answers with the text heard so far. The same audio is kept here too, so when the socket fails
// at any moment the whole recording still goes the usual way (POST as WAV): nothing spoken is lost.
//
// On a phone the PCM comes from expo-audio's AudioStream (native, in the binary with expo-audio 57).
// A build without it has no live mode and records as before. The web build reads the browser microphone.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { ensureFreshToken } from '@/api/client';
import type { UploadFile } from '@/api/formFile';
import { API_BASE_URL } from '@/constants';
import type { DictationSource } from './api';

const RATE = 16_000;
/** 100 ms. */
const FRAME = 1_600;
/** How long the final text may take after the button is let go. */
const FINAL_MS = 30_000;
const isWeb = Platform.OS === 'web';

interface PcmBuffer {
  data: ArrayBuffer;
  sampleRate: number;
  channels: number;
}
interface NativeStream {
  start(): Promise<void>;
  stop(): void;
  release?(): void;
  addListener(event: 'audioStreamBuffer', fn: (b: PcmBuffer) => void): { remove(): void };
}
type StreamClass = new (o: { sampleRate: number; channels: number; encoding: 'int16' }) => NativeStream;

function nativeStream(): StreamClass | null {
  const m = requireOptionalNativeModule<{ AudioStream?: StreamClass }>('ExpoAudio');
  return typeof m?.AudioStream === 'function' ? m.AudioStream : null;
}

export function liveSupported(): boolean {
  if (typeof WebSocket === 'undefined') return false;
  if (isWeb) return typeof AudioContext !== 'undefined' && 'createScriptProcessor' in AudioContext.prototype;
  return !!nativeStream();
}

/**
 * The final text, or what the doctor already saw when the service settled for less (it may drop its
 * last open words at the end): words that were on the screen are never taken away.
 */
export function settled(final: string, seen: string): string {
  const f = final.trim();
  const s = seen.trim();
  return s.length > f.length && s.startsWith(f) ? s : f;
}

export function socketUrl(source: DictationSource, field: string): string {
  const q = [`source=${source}`, field ? `field=${encodeURIComponent(field.slice(0, 120))}` : ''].filter(Boolean).join('&');
  return `${API_BASE_URL.replace(/\/+$/, '').replace(/^http/, 'ws')}/ws/dictation?${q}`;
}

/** Mono 16-bit samples at any rate → 16 kHz, each output sample the mean of the input it covers. */
export function resampler(): (input: Int16Array | Float32Array, rate: number, push: (s: number) => void) => void {
  let acc = 0;
  let n = 0;
  let t = 0;
  return (input, rate, push) => {
    const step = rate / RATE;
    const scale = input instanceof Int16Array ? 1 / 0x8000 : 1;
    for (let i = 0; i < input.length; i++) {
      acc += input[i]! * scale;
      n += 1;
      t += 1;
      if (t >= step) {
        const s = Math.max(-1, Math.min(1, acc / n));
        push(s < 0 ? s * 0x8000 : s * 0x7fff);
        acc = 0;
        n = 0;
        t -= step;
      }
    }
  };
}

export function wavOf(chunks: Int16Array[], samples: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const ascii = (at: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  v.setUint32(4, 36 + samples * 2, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  ascii(36, 'data');
  v.setUint32(40, samples * 2, true);
  let at = 44;
  for (const c of chunks) {
    new Int16Array(buf, at, c.length).set(c);
    at += c.length * 2;
  }
  return buf;
}

/** The recording as a file for the usual upload. */
async function wavFile(wav: ArrayBuffer): Promise<UploadFile> {
  const name = `speech-${Date.now().toString(36)}.wav`;
  if (isWeb) return { uri: URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })), name, mimeType: 'audio/wav' };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const f = new File(Paths.cache, name);
  f.create();
  f.write(new Uint8Array(wav));
  return { uri: f.uri, name, mimeType: 'audio/wav' };
}

/** Microphone → PCM callback; returns the way to stop it. */
async function listen(onPcm: (x: Int16Array | Float32Array, rate: number) => void): Promise<() => void> {
  if (isWeb) {
    const media = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = new AudioContext();
    void ctx.resume();
    const mic = ctx.createMediaStreamSource(media);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    // A processor only runs while connected to the output; silence keeps the doctor from hearing themselves.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    mic.connect(proc);
    proc.connect(mute);
    mute.connect(ctx.destination);
    proc.onaudioprocess = (e) => onPcm(e.inputBuffer.getChannelData(0), ctx.sampleRate);
    return () => {
      proc.onaudioprocess = null;
      mic.disconnect();
      proc.disconnect();
      mute.disconnect();
      void ctx.close().catch(() => undefined);
      media.getTracks().forEach((tr) => tr.stop());
    };
  }
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const a = require('expo-audio') as typeof import('expo-audio');
  // iOS records only in this mode. It is switched back when the stream ends.
  await a.setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
  const Stream = nativeStream()!;
  const stream = new Stream({ sampleRate: RATE, channels: 1, encoding: 'int16' });
  const sub = stream.addListener('audioStreamBuffer', (b) => {
    const all = new Int16Array(b.data);
    if (b.channels <= 1) return onPcm(all, b.sampleRate);
    const mono = new Int16Array(Math.floor(all.length / b.channels));
    for (let i = 0; i < mono.length; i++) mono[i] = all[i * b.channels]!;
    onPcm(mono, b.sampleRate);
  });
  const letGo = () => {
    sub.remove();
    try {
      stream.stop();
    } catch {
      // already stopped
    }
    stream.release?.();
    void a.setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  };
  try {
    await stream.start();
  } catch (e) {
    letGo();
    throw e;
  }
  return letGo;
}

export interface LiveRun {
  /** Stop listening, ask for the final text. Rejects when the socket failed: the audio is then in `file()`. */
  finish(): Promise<string>;
  /** Stop listening without asking for anything. */
  stopAudio(): void;
  /** Everything heard, as a WAV file for the usual upload. */
  file(): Promise<UploadFile>;
  close(): void;
}

/** Starts the microphone; the socket opens meanwhile and receives what was said before it was ready. */
export async function openLive(source: DictationSource, field: string, onWords: (text: string) => void): Promise<LiveRun> {
  const chunks: Int16Array[] = [];
  let samples = 0;
  let frame = new Int16Array(FRAME);
  let fill = 0;
  let ws: WebSocket | null = null;
  const pending: (ArrayBuffer | string)[] = [];
  let broken = false;
  let closed = false;
  let seen = '';
  let resolve!: (text: string) => void;
  let reject!: (err: Error) => void;
  const done = new Promise<string>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  done.catch(() => undefined);
  const fail = () => {
    if (broken) return;
    broken = true;
    pending.length = 0;
    reject(new Error('live dictation unavailable'));
  };
  const send = (data: ArrayBuffer | string) => {
    if (broken) return;
    if (ws?.readyState === WebSocket.OPEN) ws.send(data);
    else pending.push(data);
  };
  const flush = (n: number) => {
    const out = n === FRAME ? frame : frame.slice(0, n);
    chunks.push(out);
    samples += n;
    send(out.buffer as ArrayBuffer);
    frame = new Int16Array(FRAME);
    fill = 0;
  };
  const toRate = resampler();
  const push = (s: number) => {
    frame[fill++] = s;
    if (fill === FRAME) flush(FRAME);
  };

  let listening = true;
  const stopMic = await listen((x, rate) => {
    if (listening) toRate(x, rate, push);
  });
  const stopAudio = () => {
    if (!listening) return;
    listening = false;
    stopMic();
  };

  void ensureFreshToken().then((token) => {
    if (closed || broken) return;
    if (!token) return fail();
    try {
      // React Native's WebSocket takes the protocols the same way as a browser's.
      ws = new WebSocket(socketUrl(source, field), ['bearer', token]);
    } catch {
      return fail();
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      for (const d of pending.splice(0)) ws!.send(d);
    };
    ws.onmessage = (e) => {
      let msg: { type?: string; committed?: string; partial?: string; text?: string };
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (msg.type === 'text' && !broken) {
        seen = [msg.committed, msg.partial].filter(Boolean).join(' ').trim();
        onWords(seen);
      } else if (msg.type === 'final') resolve(settled(String(msg.text ?? ''), seen));
      else if (msg.type === 'error') fail();
    };
    ws.onerror = fail;
    ws.onclose = fail; // after a final text this changes nothing
  }, fail);

  return {
    finish() {
      stopAudio();
      if (fill) flush(fill);
      send('end');
      const timer = setTimeout(fail, FINAL_MS);
      return done.finally(() => clearTimeout(timer));
    },
    stopAudio,
    file() {
      if (fill) flush(fill);
      return wavFile(wavOf(chunks, samples));
    },
    close() {
      closed = true;
      stopAudio();
      try {
        ws?.close();
      } catch {
        // already gone
      }
    },
  };
}
