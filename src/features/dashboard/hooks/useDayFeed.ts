// Passes of one day. Today they arrive over the live socket the moment they happen (web v2
// `useDashboard`): the message carries the whole pass, so the long list is not asked again.
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { passInBranch, isPass, type LiveMessage } from '@/lib/liveSocket';
import { useLiveSocket } from '@/lib/useLiveSocket';
import { dayFeedQuery } from '../api/queries';
import { hydrateDayBoard, isExitEvent, type BoardEvent } from '../utils/attendanceBoard';
import { withFresh } from '../utils/feedFilter';

/** With the socket open the list is asked again only to settle what it may have missed. */
const LIVE_POLL_MS = 5 * 60_000;
const DOWN_POLL_MS = 60_000;

export function useDayFeed(branchId: number | undefined, day: string, isToday: boolean) {
  const [fresh, setFresh] = useState<{ of: string; events: BoardEvent[] }>({ of: '', events: [] });
  const key = `${branchId ?? ''}:${day}`;
  const status = useLiveSocket(isToday, {
    message: (m: LiveMessage) => {
      if (!isPass(m) || !passInBranch(m, branchId)) return;
      const e = { ...m, id: Number(m.event_id ?? m.id) } as unknown as BoardEvent;
      if (!e.happen_time || !Number.isFinite(e.id) || !String(e.happen_time).startsWith(day)) return;
      setFresh((prev) => {
        const events = prev.of === key ? prev.events : [];
        return events.some((x) => x.id === e.id) ? prev : { of: key, events: [e, ...events].slice(0, 500) };
      });
    },
    resync: () => void q.refetch(),
  });
  const q = useQuery({
    ...dayFeedQuery(branchId, day, isToday),
    refetchInterval: !isToday ? false : status === 'live' ? LIVE_POLL_MS : DOWN_POLL_MS,
  });
  const board = useMemo(() => hydrateDayBoard(q.data), [q.data]);
  const events = useMemo(() => withFresh(board, fresh.of === key ? fresh.events : []), [board, fresh, key]);
  const added = events.length - board.latest.length;
  const addedOut = events.slice(0, added).filter(isExitEvent).length;
  return { q, events, entries: board.entries + added - addedOut, exits: board.exits + addedOut, status };
}
