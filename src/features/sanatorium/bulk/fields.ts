// Which fields a bulk edit may touch, per list (the contract's bulk-edit column). Only fields the
// single-row update already allows are offered; the server refuses an unknown one with 422.
import type { BulkEntity } from './types';

export type FieldKind = 'bool' | 'text' | 'int' | 'money' | 'date' | 'time' | 'choice' | 'ref';
export type RefKind = 'organization' | 'package' | 'doctor' | 'nurse' | 'diet';

export type BulkField = {
  key: string;
  kind: FieldKind;
  /** `choice`: option values; the label is `sanBulk.opt.<key>.<value>`. */
  options?: string[];
  ref?: RefKind;
};

const f = (key: string, kind: FieldKind, extra: Partial<BulkField> = {}): BulkField => ({ key, kind, ...extra });

export const BULK_FIELDS: Partial<Record<BulkEntity, BulkField[]>> = {
  rooms: [
    f('building', 'text'),
    f('floor', 'int'),
    f('room_type', 'text'),
    f('capacity', 'int'),
    f('price_per_day', 'money'),
    f('price_per_day_treatment', 'money'),
    f('price_mode', 'choice', { options: ['per_bed', 'per_room'] }),
    f('is_active', 'bool'),
    f('out_of_service', 'bool'),
    f('out_of_service_note', 'text'),
  ],
  guests: [f('gender', 'choice', { options: ['m', 'f'] }), f('organization_name', 'text'), f('address', 'text')],
  bookings: [
    f('planned_from', 'date'),
    f('planned_to', 'date'),
    f('guest_type', 'choice', { options: ['hotel', 'rest', 'treatment', 'contract'] }),
    f('with_treatment', 'bool'),
    f('organization_id', 'ref', { ref: 'organization' }),
    f('package_id', 'ref', { ref: 'package' }),
    f('doctor_staff_id', 'ref', { ref: 'doctor' }),
    f('nurse_staff_id', 'ref', { ref: 'nurse' }),
    f('diet_id', 'ref', { ref: 'diet' }),
  ],
  organizations: [f('price_per_day', 'money'), f('price_per_day_treatment', 'money'), f('is_active', 'bool')],
  services: [f('price', 'money'), f('category', 'text'), f('is_active', 'bool')],
  packages: [f('price', 'money'), f('nights', 'int'), f('is_active', 'bool')],
  seasons: [f('value', 'money'), f('is_active', 'bool')],
  specialties: [f('is_active', 'bool')],
  diets: [f('is_active', 'bool')],
  procedure_rooms: [f('is_active', 'bool'), f('capacity', 'int'), f('slot_minutes', 'int'), f('work_from', 'time'), f('work_to', 'time')],
};

/** Money fields that may also be moved by a percent or a fixed amount. */
export const PRICE_FIELDS: Partial<Record<BulkEntity, string[]>> = {
  rooms: ['price_per_day', 'price_per_day_treatment'],
  organizations: ['price_per_day', 'price_per_day_treatment'],
  services: ['price'],
  packages: ['price'],
};

/** Lists the server exports but never imports (no template, no import button). */
export const EXPORT_ONLY: BulkEntity[] = ['seasons'];

/** Lists that can be edited in bulk (waitlist has Excel only). */
export const canBulkEdit = (e: BulkEntity): boolean => !!BULK_FIELDS[e];

/** Lists with personal data: only the registrar exports them (the server enforces it too). */
export const PERSONAL: BulkEntity[] = ['guests', 'bookings', 'waitlist'];

export type FieldValue = { on: boolean; value: string | boolean | number | null };

/** Turns the touched fields into the request `changes`; returns an error key for a bad value. */
export function buildChanges(fields: BulkField[], state: Record<string, FieldValue>): { changes: Record<string, unknown>; error: string | null } {
  const changes: Record<string, unknown> = {};
  for (const fd of fields) {
    const s = state[fd.key];
    if (!s?.on) continue;
    const v = s.value;
    switch (fd.kind) {
      case 'bool':
        changes[fd.key] = v === true;
        break;
      case 'int': {
        const n = Number.parseInt(String(v ?? ''), 10);
        if (!Number.isFinite(n) || n < 0) return { changes, error: fd.key };
        changes[fd.key] = n;
        break;
      }
      case 'money': {
        const n = Number(String(v ?? '').replace(',', '.'));
        if (String(v ?? '').trim() === '' || !Number.isFinite(n) || n < 0) return { changes, error: fd.key };
        changes[fd.key] = n.toFixed(2);
        break;
      }
      case 'text':
        // An empty text clears the value, like a single «-» in the Excel import.
        changes[fd.key] = String(v ?? '').trim() || null;
        break;
      default:
        // date / time / choice / ref: a value is needed (a reference may be cleared with null).
        if (v === null || v === '') {
          if (fd.kind === 'ref') {
            changes[fd.key] = null;
            break;
          }
          return { changes, error: fd.key };
        }
        changes[fd.key] = v;
    }
  }
  return { changes, error: null };
}
