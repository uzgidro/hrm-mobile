// The ONE place presses are heard. On a phone: a full-size view around the app (and around each
// Modal's content) that only listens to touches as they bubble. In a browser a mouse makes no
// touches, so the window's pointer events are used instead; they also cover portals.
import React, { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { once, pressCancel, pressEnd, pressMove, pressStart } from './press';
import { fiberOfEvent, fiberOfNode } from './resolve';

/** Spread on a view whose presses must not be journalled one by one (PIN pad, secret codes). */
export const privateZone = (name: string): object => ({ actionPrivate: name });

type Phase = 'start' | 'move' | 'end' | 'cancel';

function touched(phase: Phase, e: GestureResponderEvent): void {
  try {
    const n = e.nativeEvent;
    for (const t of n.changedTouches?.length ? n.changedTouches : [n]) {
      const id = Number(t.identifier ?? 0);
      if (!once(`${phase}:${id}:${t.timestamp}:${t.pageX}:${t.pageY}`)) continue;
      if (phase === 'start') pressStart(id, t.pageX, t.pageY, fiberOfEvent(e));
      else if (phase === 'move') pressMove(id, t.pageX, t.pageY);
      else if (phase === 'end') pressEnd(id, t.pageX, t.pageY);
      else pressCancel(id);
    }
  } catch {
    /* never in the way of the press itself */
  }
}

export function ActionCapture({ children }: { children?: ReactNode }) {
  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <View
      style={styles.fill}
      collapsable={false}
      testID="action-capture"
      onTouchStart={(e) => touched('start', e)}
      onTouchMove={(e) => touched('move', e)}
      onTouchEnd={(e) => touched('end', e)}
      onTouchCancel={(e) => touched('cancel', e)}
    >
      {children}
    </View>
  );
}

/** The browser half; returns the way to stop listening. */
export function listenToPointer(target: Pick<Window, 'addEventListener' | 'removeEventListener'>): () => void {
  const on = {
    pointerdown: (e: PointerEvent) => {
      if (e.button === 0) pressStart(e.pointerId, e.clientX, e.clientY, fiberOfNode(e.target));
    },
    pointermove: (e: PointerEvent) => pressMove(e.pointerId, e.clientX, e.clientY),
    pointerup: (e: PointerEvent) => pressEnd(e.pointerId, e.clientX, e.clientY),
    pointercancel: (e: PointerEvent) => pressCancel(e.pointerId),
  };
  const entries = Object.entries(on) as [string, EventListener][];
  for (const [name, fn] of entries) target.addEventListener(name, fn, true);
  return () => {
    for (const [name, fn] of entries) target.removeEventListener(name, fn, true);
  };
}

export function useWebPressLog(): void {
  useEffect(() => (Platform.OS === 'web' && typeof window !== 'undefined' ? listenToPointer(window) : undefined), []);
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
