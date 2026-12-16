// Which lists have Excel and the edit grid, and the columns of the grid of each list: the same fields, under
// the same names, as in its form (web `bulk/fields.ts`).
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { formatDdMmYyyy } from '@/lib/dateText';
import { dietsQuery, orgsQuery, packagesQuery, servicesQuery } from '../api/sections2';
import { allSpecialtiesQuery, roomsQuery, staffQuery } from '../api/queries';
import { maskDmy } from '../components/BirthField';
import { GUEST_TYPES, SPECIALTY_KINDS } from '../types';
import { useSanFeatures } from '../utils/features';
import { DOC_TYPES, clip, maskPassportInput, normalizePhoneInput, type DocType } from '../utils/guests';
import { parseDmy } from '../utils/sanatorium';
import { SERVICE_UNITS, pickText } from '../utils/sections2';
import { defaultWithTreatment } from '../utils/treatmentPrice';
import { useWeekdayNames } from '../components/sections2/kit';
import { maskNumber, type GridField, type GridOption, type GridRow, type GridRows } from './grid';
import type { BulkEntity } from './types';

/** Lists the server exports but never imports (no template, no import button). */
export const EXPORT_ONLY: BulkEntity[] = ['seasons'];

/** Lists that can be edited in bulk (the waiting list has Excel only). */
export const canBulkEdit = (e: BulkEntity): boolean => e !== 'waitlist';

/** Lists with personal data: only the registrar exports them (the server enforces it too). */
export const PERSONAL: BulkEntity[] = ['guests', 'bookings', 'waitlist'];

const uniq = (list: (string | null | undefined)[]) =>
  [...new Set(list.map((x) => x?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

/** Mon..Sun as 0..6: five, six and seven days a week. */
const WEEKS = ['0,1,2,3,4', '0,1,2,3,4,5', '0,1,2,3,4,5,6'];

export function useGridFields(entity: BulkEntity, data: GridRows): GridField[] {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { map, on } = useSanFeatures();
  const week = useWeekdayNames();
  const bookings = entity === 'bookings';
  const withOrgs = bookings && on('documents');
  const withPackages = bookings && on('packages');
  const withDiets = bookings && on('diet');
  const rooms = useQuery(roomsQuery(entity === 'rooms'));
  const services = useQuery(servicesQuery(true, entity === 'services'));
  const orgs = useQuery(orgsQuery('', false, withOrgs || (entity === 'guests' && on('documents'))));
  const packages = useQuery(packagesQuery(false, withPackages));
  const diets = useQuery(dietsQuery(false, withDiets));
  const staff = useQuery(staffQuery(bookings));
  const specialties = useQuery(allSpecialtiesQuery(entity === 'procedure_rooms'));
  const weekKey = week.join(',');

  return useMemo((): GridField[] => {
    type Extra = Partial<GridField>;
    const own = (type: GridField['type'], key: string, label: string, width: number, more: Extra = {}): GridField => ({ key, label, type, width, ...more });
    const all: Extra = { fillable: true };
    const text = (key: string, label: string, width: number, more: Extra = {}) => own('text', key, label, width, more);
    const num = (key: string, label: string, width: number, more: Extra = {}) => own('number', key, label, width, { ...all, mask: maskNumber, ...more });
    const date = (key: string, label: string) => own('date', key, label, 130, all);
    const time = (key: string, label: string) => own('time', key, label, 120, all);
    const flag = (key: string, label: string) => own('bool', key, label, 110, all);
    const choice = (key: string, label: string, width: number, options: GridOption[], more: Extra = {}) => own('select', key, label, width, { options, required: true, ...all, ...more });
    /** Records to choose from, and those already chosen that are in no list any more (a doctor who has left). */
    const record = (key: string, label: string, q: { isPending: boolean }, options: GridOption[]) => {
      const gone = Object.entries(data.names[key] ?? {}).filter(([id]) => !options.some((o) => o.value === id));
      return own('select', key, label, 180, { numeric: true, loading: q.isPending, options: [...options, ...gone.map(([value, name]) => ({ value, label: name ?? `ID ${value}` }))], ...all });
    };
    const active = flag('is_active', t('sanatorium.s2.active'));
    const note = text('note', t('sanatorium.notes'), 220, { maxLength: 2000 });
    const names = (max: number) => [
      text('name_uz', t('sanatorium.s2.name'), 170, { maxLength: max }),
      text('name_ru', `${t('sanatorium.s2.name')} (RU)`, 170, { maxLength: max }),
      text('name_en', `${t('sanatorium.s2.name')} (EN)`, 170, { maxLength: max }),
    ];
    const workers = (role: 'is_doctor' | 'is_nurse') => (staff.data ?? []).filter((s) => s.is_active && s[role]).map((s) => ({ value: String(s.id), label: s.full_name }));

    switch (entity) {
      case 'rooms':
        return [
          text('number', t('sanatorium.roomNumber'), 120, { maxLength: 30 }),
          text('building', t('sanatorium.building'), 130, { ...all, maxLength: 100, suggestions: uniq((rooms.data ?? []).map((r) => r.building)) }),
          num('floor', t('sanatorium.floorLabel'), 90),
          text('room_type', t('sanatorium.roomType'), 140, { ...all, maxLength: 50, suggestions: uniq((rooms.data ?? []).map((r) => r.room_type)) }),
          num('capacity', t('sanatorium.capacity'), 130),
          num('price_per_day', t('sanatorium.price.room'), 160),
          num('price_per_day_treatment', t('sanatorium.price.roomTreatment'), 180),
          choice('price_mode', t('sanatorium.priceMode'), 140, [{ value: 'per_bed', label: t('sanatorium.perBed') }, { value: 'per_room', label: t('sanatorium.perRoom') }]),
          flag('is_active', t('sanatorium.active')),
          { ...flag('out_of_service', t('sanatorium.outOfService')), width: 160 },
          text('out_of_service_note', `${t('sanatorium.outOfService')}: ${t('sanatorium.outOfServiceNote').toLowerCase()}`, 220, { ...all, maxLength: 255 }),
          text('description', t('sanatorium.description'), 220, { maxLength: 2000 }),
        ];
      case 'guests':
        return [
          text('full_name', t('sanatorium.fullName'), 190, { maxLength: 255 }),
          own('typedDate', 'birth_date', t('sanatorium.birthDate'), 140, {
            get: (r) => formatDdMmYyyy(r.birth_date as string | null),
            mask: (v, _cell, before) => maskDmy(v, before),
            valid: (v) => v.trim() === '' || parseDmy(v) !== null,
            parse: (v) => parseDmy(v),
            maxLength: 10,
          }),
          choice('gender', t('sanatorium.genderLabel'), 110, (['m', 'f'] as const).map((g) => ({ value: g, label: t(`sanatorium.gender.${g}`) })), { required: false }),
          choice('document_type', t('sanatorium.docType.label'), 170, DOC_TYPES.map((d) => ({ value: d as string, label: t(`sanatorium.docType.${d}`) })), { fillable: false }),
          text('passport', t('sanatorium.passport'), 140, { mask: (v, cell) => maskPassportInput(v, (cell('document_type') || undefined) as DocType | undefined) }),
          text('phone', t('sanatorium.phone'), 160, { mask: (v) => clip(v, 20), parse: (v) => normalizePhoneInput(v).trim() || null }),
          text('organization_name', t('sanatorium.organization'), 200, { ...all, maxLength: 255, suggestions: uniq((orgs.data ?? []).map((o) => o.name)) }),
          text('address', t('sanatorium.address'), 200, { ...all, maxLength: 255 }),
          note,
        ];
      case 'bookings':
        return [
          own('static', 'guest', t('sanatorium.fullName'), 190),
          own('static', 'room', t('sanatorium.room'), 130),
          date('planned_from', t('sanatorium.dateFrom')),
          date('planned_to', t('sanatorium.dateTo')),
          // The type brings its usual «with treatment»; that cell changes colour too and can be set back.
          choice('guest_type', t('sanatorium.guestTypeLabel'), 160, GUEST_TYPES.map((g) => ({ value: g as string, label: t(`sanatorium.guestType.${g}`) })), {
            also: (v) => ({ with_treatment: defaultWithTreatment(v as never) ? '1' : '0' }),
          }),
          { ...flag('with_treatment', t('sanatorium.price.withTreatment')), width: 130 },
          record('doctor_staff_id', t('sanatorium.doctor'), staff, workers('is_doctor')),
          record('nurse_staff_id', t('sanatorium.nurse'), staff, workers('is_nurse')),
          ...(withOrgs ? [record('organization_id', t('sanatorium.s2.organization'), orgs, (orgs.data ?? []).map((o) => ({ value: String(o.id), label: o.name })))] : []),
          ...(withPackages ? [record('package_id', t('sanatorium.s2.package'), packages, (packages.data ?? []).map((p) => ({ value: String(p.id), label: pickText(p as never, 'name', lang) })))] : []),
          ...(withDiets ? [record('diet_id', t('sanatorium.s2.diet'), diets, (diets.data ?? []).map((d) => ({ value: String(d.id), label: `${d.code} · ${pickText(d as never, 'name', lang)}` })))] : []),
          note,
        ];
      case 'organizations':
        return [
          text('name', t('sanatorium.s2.orgName'), 190, { maxLength: 255 }),
          text('tin', t('sanatorium.s2.tin'), 130, { maxLength: 20 }),
          text('address', t('sanatorium.address'), 200, { maxLength: 255 }),
          text('bank_name', t('sanatorium.s2.bankName'), 170, { ...all, maxLength: 150 }),
          text('bank_account', t('sanatorium.s2.bankAccount'), 190, { maxLength: 40 }),
          text('bank_mfo', t('sanatorium.s2.bankMfo'), 110, { ...all, maxLength: 10 }),
          text('contact_person', t('sanatorium.s2.contactPerson'), 180, { maxLength: 150 }),
          text('contact_phone', t('sanatorium.s2.contactPhone'), 160, { maxLength: 50 }),
          text('contract_no', t('sanatorium.s2.contractNo'), 150, { maxLength: 60 }),
          { ...date('contract_date', t('sanatorium.s2.contractDate')), width: 150 },
          num('price_per_day', t('sanatorium.price.room'), 160),
          num('price_per_day_treatment', t('sanatorium.price.roomTreatment'), 180),
          active,
          note,
        ];
      case 'services':
        return [
          ...names(150),
          text('category', t('sanatorium.s2.category'), 150, { ...all, maxLength: 80, suggestions: uniq((services.data ?? []).map((s) => s.category)) }),
          choice('unit', t('sanatorium.s2.unitLabel'), 130, SERVICE_UNITS.map((u) => ({ value: u as string, label: t(`sanatorium.s2.unit.${u}`) }))),
          num('price', t('sanatorium.s2.price'), 140),
          num('duration_min', t('sanatorium.s2.durationMin'), 150),
          num('capacity', t('sanatorium.s2.capacity'), 150),
          active,
        ];
      case 'packages':
        return [
          ...names(150),
          num('nights', t('sanatorium.s2.nights'), 120),
          num('price', t('sanatorium.s2.price'), 140),
          choice('price_mode', t('sanatorium.s2.priceMode'), 150, (['per_person', 'per_room'] as const).map((m) => ({ value: m, label: t(`sanatorium.s2.mode.${m}`) }))),
          active,
        ];
      case 'seasons': {
        const sameMode = new Set(data.rows.map((r) => r.mode)).size < 2;
        return [
          text('name', t('sanatorium.s2.name'), 180, { maxLength: 150 }),
          date('date_from', t('sanBulk.grid.seasonFrom')),
          date('date_to', t('sanBulk.grid.seasonTo')),
          own('static', 'mode', t('sanatorium.s2.modeLabel'), 130, { get: (r) => t(`sanatorium.s2.seasonMode.${r.mode === 'percent' ? 'percent' : 'fixed'}`) }),
          // «10» is a percent in one rule and a sum in another: one value goes to all only among rules of one kind.
          num('value', t('sanBulk.grid.value'), 120, { fillable: sameMode }),
          num('priority', t('sanatorium.s2.priority'), 110),
          active,
        ];
      }
      case 'specialties':
        return [
          text('name', t('sanatorium.name'), 200, { maxLength: 150 }),
          choice('kind', t('sanatorium.kindLabel'), 150, SPECIALTY_KINDS.map((k) => ({ value: k as string, label: t(`sanatorium.kind.${k}`) }))),
          active,
        ];
      case 'diets':
        return [text('code', t('sanatorium.s2.dietCode'), 110, { maxLength: 20 }), ...names(120), text('description', t('sanatorium.s2.description'), 240, { maxLength: 1000 }), active];
      case 'procedure_rooms': {
        const short = weekKey.split(',');
        const days = (r: GridRow) => (Array.isArray(r.weekdays) ? [...(r.weekdays as number[])].sort((a, b) => a - b).join(',') : '');
        const weeks = [...new Set([...WEEKS, ...data.rows.map(days).filter(Boolean)])];
        return [
          text('name', t('sanatorium.s2.procRoomName'), 180, { maxLength: 150 }),
          text('building', t('sanatorium.building'), 130, { ...all, maxLength: 100 }),
          record('specialty_id', t('sanatorium.specialty'), specialties, (specialties.data ?? []).filter((s) => s.kind === 'procedure' && s.is_active).map((s) => ({ value: String(s.id), label: s.name }))),
          num('capacity', t('sanatorium.s2.capacity'), 150),
          num('slot_minutes', t('sanatorium.s2.slotMinutes'), 150),
          time('work_from', t('sanatorium.s2.workFrom')),
          time('work_to', t('sanatorium.s2.workTo')),
          choice('weekdays', t('sanatorium.s2.weekdays'), 200, weeks.map((w) => ({ value: w, label: w.split(',').map((d) => short[Number(d)]).join(', ') })), {
            get: days,
            parse: (v) => (v ? v.split(',').map(Number) : []),
          }),
          text('description', t('sanatorium.s2.description'), 220, { maxLength: 255 }),
          active,
        ];
      }
      default:
        return [];
    }
    // `map` stands for `on`, which is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entity, data, t, lang, map, weekKey, rooms.data, services.data, orgs.data, orgs.isPending, packages.data, packages.isPending, diets.data, diets.isPending, staff.data, staff.isPending, specialties.data, specialties.isPending]);
}
