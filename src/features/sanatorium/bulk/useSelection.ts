// Row selection of a list: off by default (a tap on a row opens it as before); «Select» turns it on.
import { useCallback, useEffect, useRef, useState } from 'react';

export type Selection = {
  on: boolean;
  ids: number[];
  count: number;
  has: (id: number) => boolean;
  toggle: (id: number) => void;
  start: () => void;
  stop: () => void;
  setAll: (ids: number[]) => void;
};

/** `resetKey`: a string that changes with the screen's filters / search — the picked rows are dropped then, so hidden rows are never edited. */
export function useSelection(resetKey = ''): Selection {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<number[]>([]);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    setIds([]);
  }, [resetKey]);
  const toggle = useCallback((id: number) => setIds((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])), []);
  const start = useCallback(() => setOn(true), []);
  const stop = useCallback(() => {
    setOn(false);
    setIds([]);
  }, []);
  const setAll = useCallback((list: number[]) => setIds(list), []);
  return { on, ids, count: ids.length, has: (id) => ids.includes(id), toggle, start, stop, setAll };
}
