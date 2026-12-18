// Press-and-hold recording → text (port of v2 useDictation).
//
// The recording is stored on the device before it is sent and removed when its text has arrived.
// Without a connection it waits there and becomes text as soon as the server answers — also after the
// app was closed, when the same form is opened again.
//
// ⚠️ One patient's words must never land in another's form: the form is keyed by the record, so an
// answer that arrives after it was closed is not shown anywhere. The recording waits under ITS record.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isAxiosError } from 'axios';
import * as Crypto from 'expo-crypto';
import { audioFile, isTemporary, keepAudio, listUnsent, putUnsent, removeUnsent, useRetry, useUnsent, type Unsent } from '@/lib/unsent';
import type { UploadFile } from '@/api/formFile';
import { sendSpeech, type DictationSource } from './api';
import { openLive, type LiveRun } from './live';
import { askMicPermission, deleteRecording, startRecording, type Recording } from './recorder';

/** Where a field's recordings wait until they become text: `<module>|<record>|<field>`. */
export type ClipKey = `${DictationSource}|${string}|${string}`;
export const sourceOf = (key: ClipKey) => key.split('|')[0] as DictationSource;
/** The form field a recording was spoken into: kept with it for model training. */
export const fieldOf = (key: string) => key.split('|').slice(2).join('|');
const clipsOf = async (key: string) => (await listUnsent('clip', key)).filter((c) => c.key === key);
const toText = async (clip: Unsent, signal?: AbortSignal) =>
  sendSpeech(sourceOf(clip.key as ClipKey), await audioFile(clip.audio!), signal, fieldOf(clip.key));
/** Speech cannot be repeated word for word, so any server failure is worth another try; a refusal is final. */
const keepable = (e: unknown) => isTemporary(e) || (isAxiosError(e) && (e.response?.status ?? 0) >= 500);

/** Longest single recording; the server's own limit is slightly above it. */
export const MAX_MS = 120_000;
/** Shorter than this is a tap, not speech. */
export const MIN_MS = 400;
/** People let go of the button while still saying the last syllable. */
export const TAIL_MS = 250;

export type DictationState = 'idle' | 'starting' | 'recording' | 'working';
export type DictationNote = 'hold' | 'allowed' | 'blocked' | 'missing' | 'silent' | 'unavailable' | 'tooLong' | 'tooMany' | 'failed' | 'limit';

export function noteFor(err: unknown): DictationNote {
  const status = isAxiosError(err) ? err.response?.status : undefined;
  if (status === 413) return 'tooLong';
  if (status === 429) return 'tooMany';
  if (status === 502 || status === 503 || status === 504) return 'unavailable';
  return 'failed';
}

/** The phone has one microphone: a second finger on another field's button must not start a second recording. */
let micTaken = false;

export interface LiveOptions {
  /** The server and the phone can show the words while speaking (see `live.ts`). */
  on: boolean;
  /** The words heard so far; `null` = take them back out (the final text comes by `onText`). */
  onWords: (text: string | null) => void;
}

/** `late` = it waited for the connection: the doctor may be typing elsewhere by now. */
export function useDictation(key: ClipKey, onText: (text: string, late: boolean) => void, live?: LiveOptions) {
  const [state, setState] = useState<DictationState>('idle');
  const [note, setNote] = useState<DictationNote | null>(null);
  const [seconds, setSeconds] = useState(0);
  const held = useRef(false);
  const busy = useRef(false);
  const run = useRef(0);
  const endRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onTextRef = useRef(onText);
  const liveRef = useRef(live);
  useEffect(() => {
    onTextRef.current = onText;
    liveRef.current = live;
  });

  /** The recording whose answer the button itself is waiting for. */
  const [sending, setSending] = useState<string | null>(null);
  const sendingRef = useRef<string | null>(null);
  const waiting = useUnsent('clip', key).filter((x) => x.key === key && x.id !== sending).length;
  const waitingRef = useRef(waiting);
  useEffect(() => {
    waitingRef.current = waiting;
  }, [waiting]);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const draining = useRef(false);
  /** Waiting recordings → text, oldest first. */
  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      for (const clip of await clipsOf(key)) {
        if (clip.id === sendingRef.current) continue;
        let text = '';
        let refused = false;
        try {
          text = await toText(clip);
        } catch (e) {
          if (keepable(e) || !alive.current) return;
          refused = true;
          setNote(noteFor(e));
        }
        // Thrown away by hand meanwhile, or the form is gone: then it keeps waiting there.
        if (!alive.current || !(await clipsOf(key)).some((x) => x.id === clip.id)) return;
        if (text) onTextRef.current(text, true);
        else if (!refused) setNote('silent');
        await removeUnsent(clip.id);
      }
    } finally {
      draining.current = false;
    }
  }, [key]);
  useRetry(waiting > 0, () => void drain());
  // Left from before: the app was closed or the form was left.
  useEffect(() => {
    void drain();
  }, [drain]);
  const dropWaiting = useCallback(async () => {
    for (const x of await clipsOf(key)) if (x.id !== sendingRef.current) await removeUnsent(x.id);
  }, [key]);

  /** Forget everything in flight; nothing of it may reach the form any more. */
  const discard = useCallback(() => {
    run.current += 1;
    held.current = false;
    busy.current = false;
    endRef.current?.();
    endRef.current = null;
    abortRef.current?.abort();
    abortRef.current = null;
    setState('idle');
  }, []);
  useEffect(() => discard, [discard]);

  const press = useCallback(async () => {
    if (busy.current || micTaken) return;
    busy.current = true;
    held.current = true;
    micTaken = true;
    const id = ++run.current;
    const mine = () => run.current === id;
    const finish = (n: DictationNote | null) => {
      if (!mine()) return;
      busy.current = false;
      held.current = false;
      setNote(n);
      setState('idle');
    };
    setNote(null);
    setSeconds(0);
    setState('starting');

    const words = (w: string | null) => {
      if (mine()) liveRef.current?.onWords(w);
    };
    let rec: Recording | null = null;
    let lv: LiveRun | null = null;
    try {
      const permission = await askMicPermission();
      if (permission !== 'granted' || !mine()) {
        micTaken = false;
        return finish(permission === 'denied' ? 'blocked' : 'allowed');
      }
      // Live only when nothing older still waits, so that the sentences keep their order.
      if (liveRef.current?.on && !waitingRef.current) {
        try {
          lv = await openLive(sourceOf(key), fieldOf(key), words);
        } catch {
          // The stream would not start: the usual recording below.
        }
      }
      if (!lv) rec = await startRecording();
    } catch {
      micTaken = false;
      return finish('missing');
    }

    const began = Date.now();
    let hitLimit = false;
    let ended = false;
    /** A finished recording → stored on the device → text (or it waits there for the connection). */
    const deliver = async (file: UploadFile) => {
      // Earlier speech goes first, so that the sentences keep their order.
      const queued = (await clipsOf(key)).length > 0;
      const clip = { id: Crypto.randomUUID(), kind: 'clip' as const, key, at: Date.now() };
      const own = (v: string | null) => {
        sendingRef.current = v;
        setSending(v);
      };
      if (!queued) own(clip.id);
      const stored: Unsent = { ...clip, audio: await keepAudio(clip.id, file) };
      await putUnsent(stored);
      if (queued) {
        finish(null);
        return void drain();
      }
      try {
        const abort = new AbortController();
        abortRef.current = abort;
        const text = await toText(stored, abort.signal);
        if (!mine()) return;
        if (text) onTextRef.current(text, false);
        await removeUnsent(clip.id);
        finish(!text ? 'silent' : hitLimit ? 'limit' : null);
      } catch (e) {
        if (!mine()) return;
        if (!keepable(e)) await removeUnsent(clip.id);
        finish(keepable(e) ? null : noteFor(e));
      } finally {
        if (sendingRef.current === clip.id) own(null);
      }
    };
    const end = async () => {
      if (ended) return;
      ended = true;
      clearInterval(clock);
      clearTimeout(limit);
      const length = Date.now() - began;
      if (lv) {
        const run = lv;
        run.stopAudio();
        micTaken = false;
        if (!mine() || length < MIN_MS + TAIL_MS) {
          run.close();
          words(null);
          return finish('hold');
        }
        endRef.current = null;
        held.current = false;
        setState('working');
        let text: string;
        try {
          text = await run.finish();
        } catch {
          // The socket failed: the same audio goes the usual way.
          const file = await run.file().catch(() => null);
          run.close();
          if (!mine()) return void deleteRecording(file);
          words(null);
          if (!file) return finish('failed');
          return deliver(file);
        }
        run.close();
        if (!mine()) return;
        if (text) onTextRef.current(text, false);
        else words(null);
        return finish(!text ? 'silent' : hitLimit ? 'limit' : null);
      }
      const file = await rec!.stop();
      micTaken = false;
      if (!mine() || !file || length < MIN_MS + TAIL_MS) {
        void deleteRecording(file);
        return finish('hold');
      }
      endRef.current = null;
      held.current = false;
      setState('working');
      return deliver(file);
    };
    const clock = setInterval(() => {
      if (mine()) setSeconds(Math.floor((Date.now() - began) / 1000));
    }, 250);
    const limit = setTimeout(() => {
      hitLimit = true;
      void end();
    }, MAX_MS);
    // Let go (or closed the form) while the microphone was still starting.
    if (!mine() || !held.current) return void end();
    endRef.current = () => void end();
    setState('recording');
  }, [key, drain]);

  const release = useCallback(() => {
    if (!held.current) return;
    held.current = false;
    const end = endRef.current;
    if (end) setTimeout(end, TAIL_MS);
  }, []);

  // A call or the Home button mid-press never delivers the finger-up.
  useEffect(() => {
    if (state !== 'recording') return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') release();
    });
    return () => sub.remove();
  }, [state, release]);

  return { state, note, seconds, waiting, press, release, retry: drain, dropWaiting };
}
