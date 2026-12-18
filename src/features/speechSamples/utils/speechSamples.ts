// Speech samples (web v2 SpeechSamplesPage): types and pure helpers.
import type { Tone } from '@/ui';

export type SampleStatus = 'new' | 'checked' | 'rejected';
export type SampleSource = 'medical' | 'sanatorium';

export const STATUSES: SampleStatus[] = ['new', 'checked', 'rejected'];
export const SOURCES: SampleSource[] = ['medical', 'sanatorium'];
export const STATUS_TONE: Record<SampleStatus, Tone> = { new: 'brand', checked: 'success', rejected: 'neutral' };

export interface Sample {
  id: number;
  created_at: string;
  source: SampleSource;
  field?: string | null;
  model: string;
  duration: number;
  text: string;
  corrected_text?: string | null;
  status: SampleStatus;
  user?: { id: number; name?: string | null } | null;
  checked_by?: string | null;
  checked_at?: string | null;
}

export interface SamplesPage {
  total: number;
  items: Sample[];
  counts: Record<SampleStatus, number>;
  seconds: Record<SampleStatus, number>;
  models: string[];
  keeping: boolean;
  keep_days: number;
  page: number;
  pages: number;
}

export interface SampleFilters {
  status: SampleStatus | '';
  source: SampleSource | '';
  model: string;
  from: string;
  to: string;
}

export const EMPTY_FILTERS: SampleFilters = { status: '', source: '', model: '', from: '', to: '' };

export const isRangeInvalid = (f: SampleFilters) => !!f.from && !!f.to && f.from > f.to;
export const filterCount = (f: SampleFilters) => Object.values(f).filter(Boolean).length;

/** Query params shared by the list and the export (no page/size). */
export function sampleParams(f: SampleFilters, q: string): Record<string, string> {
  const p: Record<string, string> = {};
  if (f.status) p.status = f.status;
  if (f.source) p.source = f.source;
  if (f.model) p.model = f.model;
  if (q.trim()) p.q = q.trim();
  if (f.from) p.date_from = f.from;
  if (f.to) p.date_to = f.to;
  return p;
}

export const secs = (v: number) => `${(v || 0).toFixed(1)} s`;
export const minutes = (v: number) => ((v || 0) / 60).toFixed(1);
/** What the list shows: the human-corrected text wins over the model's. */
export const shownText = (r: Sample) => r.corrected_text ?? r.text ?? '';
