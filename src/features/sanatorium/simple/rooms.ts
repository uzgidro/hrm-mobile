// Choosing a room: the filter by type, the room to offer for a type and who sleeps there. Pure, any server.
import dayjs from 'dayjs';
import type { AvailabilityRoom } from '../types';
import { sexOf } from '../utils/sexOfName';
import type { ArrivalOptions, OptionRoom } from './types';

type Typed = { room_type?: string | null };
const fold = (v?: string | null) => (v ?? '').trim().toLocaleLowerCase();

export const ofType = (r: Typed, type?: string | null): boolean => !type || fold(r.room_type) === fold(type);

/** The room types of a list, each once, spelled as its first room spells it. */
export function roomTypes(rooms: Typed[]): string[] {
  const seen = new Map<string, string>();
  for (const r of rooms) if (fold(r.room_type) && !seen.has(fold(r.room_type))) seen.set(fold(r.room_type), r.room_type!.trim());
  return [...seen.values()].sort((a, b) => a.localeCompare(b));
}

/** A room for the whole party: free, and nobody of the other sex lives there (`fits` of the server says both). */
const takesAll = (r: OptionRoom, people: number) => r.fits !== false && (!r.own || r.own >= people || r.free_beds >= people);

/** The room to offer: the server's choice when it is of the wanted type, else the first fitting one in the server's order. */
export function suggestRoom(o: Pick<ArrivalOptions, 'rooms' | 'suggested_room_id'> | undefined, type: string | undefined, people: number): number | null {
  if (!o) return null;
  if (!type) return o.suggested_room_id ?? null;
  const mine = o.rooms.find((r) => r.id === o.suggested_room_id);
  if (mine && ofType(mine, type)) return mine.id;
  return o.rooms.find((r) => ofType(r, type) && takesAll(r, people))?.id ?? null;
}

export type RoomSex = 'm' | 'f' | 'mf';
export const SEX_LABEL = { f: 'sanTurn.room.women', m: 'sanTurn.room.men', mf: 'sanTurn.room.mixed' } as const;

/** Who sleeps in a room of the occupancy grid in [from, to): from the guests' cards and names, children left out. */
export function sexOfGridRoom(r: Pick<AvailabilityRoom, 'stays'>, from: string, to: string, childLimit = 14): RoomSex | null {
  const found = new Set<string>();
  for (const s of r.stays ?? []) {
    if (s.planned_from >= to || s.planned_to <= from) continue;
    if (s.guest?.birth_date && dayjs(from).diff(dayjs(s.guest.birth_date), 'year') <= childLimit) continue;
    const x = sexOf(s.guest ?? {});
    if (x) found.add(x);
  }
  return found.size > 1 ? 'mf' : (([...found][0] as RoomSex | undefined) ?? null);
}
