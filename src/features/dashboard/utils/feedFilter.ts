// Filters of the live list of passes: pure rules.
import { foldText } from '@/utils/searchFold';
import { isExitEvent, type BoardEvent } from './attendanceBoard';

export type FeedDir = 'all' | 'in' | 'out' | 'inside';
export interface FeedFilter {
  dir: FeedDir;
  search: string;
  departmentId: number | null;
  guests: boolean;
  phone: boolean;
}

export const NO_FILTER: FeedFilter = { dir: 'all', search: '', departmentId: null, guests: false, phone: false };

const personKey = (e: BoardEvent): string | null =>
  e.employee_id != null ? `e${e.employee_id}` : e.visitor_id != null ? `v${e.visitor_id}` : null;

/** The last pass of everyone whose last pass was an entry. `events` — the whole day, newest first. */
export function insidePasses(events: BoardEvent[]): BoardEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => {
    const who = personKey(e);
    if (!who || seen.has(who)) return false;
    seen.add(who);
    return !isExitEvent(e);
  });
}

export function filterFeed(events: BoardEvent[], f: FeedFilter): BoardEvent[] {
  const needle = foldText(f.search.trim());
  const base = f.dir === 'inside' ? insidePasses(events) : events;
  return base.filter((e) => {
    if (f.dir === 'in' && isExitEvent(e)) return false;
    if (f.dir === 'out' && !isExitEvent(e)) return false;
    if (f.guests && e.visitor_id == null) return false;
    if (f.phone && !e.mobile_checkin) return false;
    if (f.departmentId != null && e.employee?.department?.id !== f.departmentId) return false;
    if (!needle) return true;
    const who = [e.employee?.legal_name, e.employee?.job_position?.name, e.employee?.department?.name, e.visitor?.legal_name, e.visitor?.organization_name];
    return foldText(who.filter(Boolean).join(' ')).includes(needle);
  });
}

/** Departments met in the day's passes, by name. */
export function feedDepartments(events: BoardEvent[]): { value: number; label: string }[] {
  const out = new Map<number, string>();
  for (const e of events) {
    const d = e.employee?.department;
    if (d?.id != null && d.name) out.set(d.id, d.name);
  }
  return [...out].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Socket passes the server's list does not have yet go on top of it. */
export function withFresh(board: { maxId: number | null; latest: BoardEvent[] }, fresh: BoardEvent[]): BoardEvent[] {
  const add = fresh.filter((e) => board.maxId == null || e.id == null || Number(e.id) > board.maxId);
  return add.length ? [...add, ...board.latest] : board.latest;
}
