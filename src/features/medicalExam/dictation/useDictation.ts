// Press-and-hold recording → text (port of v2 useDictation).
//
// ⚠️ Closing the form DROPS a recording or an answer still on its way: one patient's words must never
// land in another's form. The form is keyed by the record, so switching records is closing it.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isAxiosError } from 'axios';
import { sendSpeech } from './api';
import { askMicPermission, deleteRecording, startRecording, type Recording } from './recorder';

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

export function useDictation(onText: (text: string) => void) {
  const [state, setState] = useState<DictationState>('idle');
  const [note, setNote] = useState<DictationNote | null>(null);
  const [seconds, setSeconds] = useState(0);
  const held = useRef(false);
  const busy = useRef(false);
  const run = useRef(0);
  const endRef = useRef<(() => void) | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  });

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

    let rec: Recording;
    try {
      const permission = await askMicPermission();
      if (permission !== 'granted' || !mine()) {
        micTaken = false;
        return finish(permission === 'denied' ? 'blocked' : 'allowed');
      }
      rec = await startRecording();
    } catch {
      micTaken = false;
      return finish('missing');
    }

    const began = Date.now();
    let hitLimit = false;
    let ended = false;
    const end = async () => {
      if (ended) return;
      ended = true;
      clearInterval(clock);
      clearTimeout(limit);
      const length = Date.now() - began;
      const file = await rec.stop();
      micTaken = false;
      try {
        if (!mine()) return;
        endRef.current = null;
        held.current = false;
        if (!file || length < MIN_MS + TAIL_MS) return finish('hold');
        setState('working');
        const abort = new AbortController();
        abortRef.current = abort;
        const text = await sendSpeech(file, abort.signal);
        if (!mine()) return;
        if (text) onTextRef.current(text);
        finish(!text ? 'silent' : hitLimit ? 'limit' : null);
      } catch (e) {
        finish(noteFor(e));
      } finally {
        void deleteRecording(file);
      }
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
  }, []);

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

  return { state, note, seconds, press, release };
}
