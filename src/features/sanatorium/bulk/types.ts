// Contract of the Excel import / export / bulk edit endpoints (`/sanatorium/excel/*`, `/sanatorium/bulk/*`).

export type BulkEntity =
  | 'rooms'
  | 'guests'
  | 'bookings'
  | 'organizations'
  | 'services'
  | 'packages'
  | 'seasons'
  | 'specialties'
  | 'diets'
  | 'procedure_rooms'
  | 'waitlist';

export type Change = { key: string; label: string; old: string | null; new: string | null };

export type ImportRowStatus = 'new' | 'update' | 'unchanged' | 'exists' | 'error';

export type ImportPreview = {
  total: number;
  new: number;
  update: number;
  unchanged: number;
  exists: number;
  with_errors: number;
  ignored_columns: string[];
  file_hash: string;
  columns: { key: string; label: string }[];
  rows: {
    row: number;
    status: ImportRowStatus;
    title: string;
    values: Record<string, string>;
    changes: Change[];
    errors: { key: string | null; message: string; code?: string | null }[];
    /** Why an `exists` row is not written. */
    message?: string | null;
  }[];
};

export type ImportResult = {
  created: number;
  updated: number;
  skipped: number;
  failed: { row: number; title: string; message: string }[];
};

export type PriceChange = { field: string; mode: 'percent' | 'amount'; value: number; round_to?: number };

export type BulkBody = {
  ids: number[];
  changes: Record<string, unknown>;
  price_change?: PriceChange;
  dry_run?: boolean;
  /** Made once per opened preview; the same id applies the write once. */
  op_id?: string;
};

export type BulkResult = {
  total: number;
  succeeded: number;
  failed: number;
  /** `id` is null for a failed row of «add many rooms» (and in its dry run). */
  results: { id: number | null; title: string; ok: boolean; message: string | null; changes: Change[] }[];
};

export type RoomsCreateBody = {
  numbers: string;
  building?: string | null;
  floor?: number | null;
  room_type?: string | null;
  capacity: number;
  price_per_day: string;
  price_per_day_treatment?: string | null;
  price_mode: 'per_bed' | 'per_room';
  dry_run?: boolean;
  op_id?: string;
};
