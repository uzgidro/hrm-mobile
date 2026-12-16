// Pure logic of the edit grid (the web `BulkEditGrid`): what a cell shows, which cells changed, and what is sent.
export type GridRow = { id: number; title: string } & Record<string, unknown>;
/** `names` = what the ids in the cells stand for, also for records no longer offered for choice. */
export type GridRows = { rows: GridRow[]; names: Record<string, Record<string, string | null>> };

/** `static` is only read; `typedDate` is typed as `14.03.1985` (a calendar is too slow for a birth year). */
export type GridFieldType = 'text' | 'number' | 'select' | 'bool' | 'date' | 'typedDate' | 'time' | 'static';
export type GridOption = { value: string; label: string };
export type GridField = {
  key: string;
  label: string;
  type: GridFieldType;
  width: number;
  maxLength?: number;
  options?: GridOption[];
  loading?: boolean;
  /** A select whose value is an id: sent as a number. */
  numeric?: boolean;
  /** A select that cannot be emptied. */
  required?: boolean;
  /** Offers the «to all rows» button: only for what many rows may share. */
  fillable?: boolean;
  /** Values already in use, offered while typing. */
  suggestions?: string[];
  get?: (row: GridRow) => string;
  parse?: (value: string) => unknown;
  mask?: (value: string, cell: (key: string) => string, before: string) => string;
  /** An unfinished value must not be saved. */
  valid?: (value: string) => boolean;
  /** Cells of the same row that follow this one. They can be set back. */
  also?: (value: string) => Record<string, string>;
};

/** Only the touched cells: row id -> field -> text of the cell. */
export type Draft = Record<number, Record<string, string>>;

export function readCell(row: GridRow, f: GridField): string {
  if (f.get) return f.get(row);
  const raw = row[f.key];
  if (f.type === 'bool') return raw ? '1' : '0';
  if (raw === null || raw === undefined) return '';
  return f.type === 'time' ? String(raw).slice(0, 5) : String(raw);
}

export const cellOf = (draft: Draft, row: GridRow, f: GridField): string => draft[row.id]?.[f.key] ?? readCell(row, f);

/** Digits with one point and a leading minus; a comma is taken as the point. */
export function maskNumber(raw: string): string {
  const v = raw.replace(/,/g, '.').replace(/[^\d.-]/g, '');
  const body = v.replace(/-/g, '');
  const dot = body.indexOf('.');
  return (v.startsWith('-') ? '-' : '') + (dot < 0 ? body : body.slice(0, dot + 1) + body.slice(dot + 1).replace(/\./g, ''));
}

export const withCell = (draft: Draft, id: number, f: GridField, value: string): Draft => ({ ...draft, [id]: { ...draft[id], [f.key]: value, ...f.also?.(value) } });

/** The first row's value goes to every row; a row that has it already keeps what follows it as well. */
export function fillDown(draft: Draft, rows: GridRow[], f: GridField): Draft {
  const first = rows[0] ? cellOf(draft, rows[0], f) : '';
  return rows.reduce((d, r) => (cellOf(d, r, f) === first ? d : withCell(d, r.id, f, first)), draft);
}

function toWire(f: GridField, v: string): unknown {
  if (f.parse) return f.parse(v);
  if (f.type === 'bool') return v === '1';
  const text = v.trim();
  if (text === '') return null;
  return f.type === 'number' || (f.type === 'select' && f.numeric) ? Number(text) : text;
}

const isBad = (f: GridField, v: string): boolean =>
  f.valid ? !f.valid(v) : f.type === 'number' ? !Number.isFinite(Number(v)) : false;

/** The changed cells of every row, as the server takes them, and the cells that cannot be saved as they are. */
export function buildPatches(rows: GridRow[], fields: GridField[], draft: Draft): { patches: Record<number, Record<string, unknown>>; bad: { id: number; key: string }[] } {
  const patches: Record<number, Record<string, unknown>> = {};
  const bad: { id: number; key: string }[] = [];
  for (const r of rows) {
    const after = draft[r.id];
    if (!after) continue;
    for (const f of fields) {
      const v = after[f.key];
      if (f.type === 'static' || v === undefined || v === readCell(r, f)) continue;
      if (isBad(f, v)) bad.push({ id: r.id, key: f.key });
      (patches[r.id] ??= {})[f.key] = toWire(f, v);
    }
  }
  return { patches, bad };
}
