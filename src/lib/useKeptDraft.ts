// Keeps what is typed in a form on the device until it is saved, and puts it back when the same form
// is opened again (see `unsent`). Unlike `useFormDraft` it restores without asking: the doctor may have
// lost the connection in the middle of a visit and must find the words where they were.
import { useCallback, useEffect, useRef, useState } from 'react';
import { listUnsent, putUnsent, removeUnsent } from './unsent';

export function useKeptDraft<T>({ key, title, about, value, initial, restore }: {
  key: string;
  title?: string;
  about?: unknown;
  value: T;
  /** The untouched form: equal to it = nothing to keep. */
  initial: T;
  restore: (value: T) => void;
}) {
  const id = `draft|${key}`;
  const json = JSON.stringify(value);
  const base = JSON.stringify(initial);
  const loaded = useRef(false);
  const last = useRef('');
  const [restored, setRestored] = useState(false);
  /** The device has been asked (and what it had is in the form). */
  const [looked, setLooked] = useState(false);
  /** Text of the already submitted draft: while it is unchanged, the form has nothing new to send. */
  const [readyJson, setReadyJson] = useState<string | null>(null);
  const cur = useRef({ value, base, restore, title, about });
  useEffect(() => {
    cur.current = { value, base, restore, title, about };
  });

  useEffect(() => {
    let live = true;
    void listUnsent('draft', key).then((all) => {
      if (!live) return;
      const found = all.find((x) => x.id === id);
      const text = found ? JSON.stringify(found.value) : cur.current.base;
      last.current = text;
      loaded.current = true;
      setLooked(true);
      if (!found || text === cur.current.base) return;
      if (found.ready) setReadyJson(text);
      setRestored(true);
      cur.current.restore(found.value as T);
    });
    return () => {
      live = false;
      loaded.current = false;
    };
  }, [id, key]);

  useEffect(() => {
    if (!loaded.current || json === last.current) return;
    last.current = json;
    if (json === base) void removeUnsent(id);
    else void putUnsent({ id, kind: 'draft', key, value: cur.current.value, title: cur.current.title, about: cur.current.about });
  }, [json, base, id, key]);

  /** Saved or thrown away. */
  const drop = useCallback(async () => {
    loaded.current = false;
    setRestored(false);
    await removeUnsent(id);
  }, [id]);
  /** Submitted without a connection: the outbox sends it. */
  const submit = useCallback(async () => {
    loaded.current = false;
    await putUnsent({ id, kind: 'draft', key, value: cur.current.value, title: cur.current.title, about: cur.current.about, ready: true });
  }, [id, key]);
  /** Thrown away, and the form stays open: what is typed next is kept again. The caller empties the form. */
  const reset = useCallback(async () => {
    last.current = cur.current.base;
    setRestored(false);
    setReadyJson(null);
    await removeUnsent(id);
  }, [id]);
  /** The same draft came from the server. `stored` = exactly this text is there, so the device needs no copy of it. */
  const adopt = useCallback((v: T, stored: boolean) => {
    if (stored) last.current = JSON.stringify(v);
    setRestored(true);
    cur.current.restore(v);
  }, []);

  return { restored, looked, ready: readyJson === json, drop, submit, reset, adopt };
}
