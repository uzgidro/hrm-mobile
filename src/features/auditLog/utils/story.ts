// «Kim nima qildi»: the people of a day and one person's day, as the server tells them.
import type { ActionRow } from './actions';

export interface PersonDay {
  user_id: number | null;
  user_name?: string | null;
  user_role?: string | null;
  branch_name?: string | null;
  first_at?: string | null;
  last_at?: string | null;
  active_seconds?: number | null;
  pages?: number;
  clicks?: number;
  searches?: number;
  files?: number;
  created?: number;
  updated?: number;
  deleted?: number;
  errors?: number;
  sources?: string[] | null;
  top_pages?: { title?: string | null; seconds?: number | null }[] | null;
}

export interface PeoplePage {
  items: PersonDay[];
  total: number;
  page: number;
  pages: number;
}

export interface StoryBlock {
  from: string;
  to: string;
  page?: string | null;
  page_title?: string | null;
  resource_label?: string | null;
  source?: string | null;
  seconds?: number | null;
  away_seconds?: number | null;
  clicks?: number;
  inputs?: number;
  steps_total?: number;
  items?: ActionRow[] | null;
}

export interface DayStory {
  user_id: number | null;
  user_name?: string | null;
  user_role?: string | null;
  branch_name?: string | null;
  day: string;
  summary?: (Omit<PersonDay, 'user_id'> & { inputs?: number }) | null;
  blocks?: StoryBlock[] | null;
  truncated?: boolean;
}

export const COUNTS = ['pages', 'clicks', 'inputs', 'searches', 'files', 'created', 'updated', 'deleted', 'errors'] as const;

/** The same thing done several times in a row is one line with a count («7 marta ketma-ket»). */
export function sameInARow(rows: ActionRow[], sentence: (r: ActionRow) => string): { row: ActionRow; times: number }[] {
  const out: { row: ActionRow; key: string; times: number }[] = [];
  for (const row of rows) {
    const key = JSON.stringify([sentence(row), row.kind, row.status_code, row.changes, row.note, row.error]);
    const last = out[out.length - 1];
    if (last?.key === key) last.times += 1;
    else out.push({ row, key, times: 1 });
  }
  return out;
}
