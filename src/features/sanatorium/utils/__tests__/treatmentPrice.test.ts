// Room price with / without treatment and the organization's contract price (round 2026-12-14).
import type { ArrivalOptions, Prefill } from '../../simple/types';
import { buildBody, derive, emptyState, estimateBody, newMember, stateFromPrefill, wizTreatment } from '../../simple/wizard/state';
import { emptyOrgDraft, orgBody, quoteBody } from '../sections2';
import { chosenTreatment, defaultWithTreatment, roomPrices, stayPriceKind, treatmentOf } from '../treatmentPrice';

const t = (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k);
const T = '2026-12-14';
const ctx = { checkIn: true, childLimit: 14, diet: true, documents: true, packages: true };
const opts: ArrivalOptions = {
  rooms: [{ id: 7, number: '101', capacity: 2, free_beds: 2, fits: true, ready: true }], suggested_room_id: 7, doctors: [], suggested_doctor_id: null,
  suggested_exam_at: null, nurses: [], suggested_nurse_id: null, diets: [], default_diet_id: null, packages: [], exam_required: false, warnings: [],
};

describe('defaults by guest type', () => {
  it('treatment and contract guests are billed with treatment, rest and hotel without', () => {
    expect(['treatment', 'contract', 'rest', 'hotel'].map((g) => defaultWithTreatment(g as never))).toEqual([true, true, false, false]);
    expect(treatmentOf(undefined, 'rest')).toBe(false);
    expect(treatmentOf(true, 'rest')).toBe(true);
  });
  it('a saved flag equal to the default follows type changes; an override is kept', () => {
    expect(chosenTreatment(true, 'treatment')).toBeUndefined();
    expect(chosenTreatment(false, 'treatment')).toBe(false);
    expect(chosenTreatment(undefined, 'hotel')).toBeUndefined();
  });
});

describe('labels', () => {
  it('one price when the treatment price is empty or the same', () => {
    expect(roomPrices(t, { price_per_day: '100000', price_per_day_treatment: null })).not.toContain('withShort');
    expect(roomPrices(t, { price_per_day: '100000', price_per_day_treatment: '100000.00' })).not.toContain('withShort');
    expect(roomPrices(t, { price_per_day: '100000', price_per_day_treatment: '150000' })).toContain('sanatorium.price.withShort');
  });
  it('a stay shows its kind, the contract price wins', () => {
    expect(stayPriceKind(t, { with_treatment: true })).toBe('sanatorium.price.withTreatment');
    expect(stayPriceKind(t, { with_treatment: false })).toBe('sanatorium.price.withoutTreatment');
    expect(stayPriceKind(t, {})).toBeNull();
    expect(stayPriceKind(t, { with_treatment: true, contract_price: { organization_name: 'UGE' } })).toContain('contractPrice');
  });
});

describe('organization prices', () => {
  it('empty prices are null, wrong ones are refused', () => {
    expect(orgBody({ ...emptyOrgDraft(), name: 'UGE' })).toMatchObject({ ok: true, body: { price_per_day: null, price_per_day_treatment: null } });
    const r = orgBody({ ...emptyOrgDraft(), name: 'UGE', price: '120 000', priceTreatment: '180000' });
    expect(r.ok && [Number(r.body.price_per_day), Number(r.body.price_per_day_treatment)]).toEqual([120000, 180000]);
    expect(orgBody({ ...emptyOrgDraft(), name: 'UGE', price: 'abc' })).toEqual({ ok: false, error: 'sanatorium.priceInvalid' });
  });
});

describe('quote', () => {
  const d = { start: T, end: '2026-12-20', adults: '1', children: [], roomId: 7, packageId: null, guestType: 'rest', services: [] };
  it('sends the flag and the organization only when chosen', () => {
    const plain = quoteBody(d);
    expect(plain.ok && plain.body).not.toHaveProperty('with_treatment');
    expect(plain.ok && plain.body).not.toHaveProperty('organization_id');
    expect(quoteBody({ ...d, treatment: true, organizationId: 3 })).toMatchObject({ ok: true, body: { with_treatment: true, organization_id: 3 } });
  });
});

describe('wizard', () => {
  it('a new booking follows the guest type unless the switch was touched', () => {
    const s = { ...emptyState(T), members: [newMember({ full_name: 'Aliyev Vali' })], guestType: 'hotel' as const };
    expect(wizTreatment(s)).toBe(false);
    expect(buildBody(s, derive(s, opts, 14), ctx).with_treatment).toBe(false);
    const on = { ...s, withTreatment: true };
    expect(buildBody(on, derive(on, opts, 14), ctx).with_treatment).toBe(true);
    expect(estimateBody(on, derive(on, opts, 14), 14)).toMatchObject({ with_treatment: true });
  });
  it('a booked stay sends the flag only when it changes', () => {
    const p = {
      source: 'stay', request_id: null, stay_ids: [5], group_key: null, start: T, end: '2026-12-20', guest_type: 'treatment', party_size: 1, room_id: 7,
      package_id: null, organization_id: null, with_meals: true, doctor_staff_id: null, nurse_staff_id: null, note: null, with_treatment: false,
      members: [{ stay_id: 5, guest_id: 1, full_name: 'Aliyev Vali', room_id: 7, room_number: '101' }],
    } as unknown as Prefill;
    const s = stateFromPrefill(p, T);
    expect(wizTreatment(s)).toBe(false);
    expect(buildBody(s, derive(s, opts, 14), ctx)).not.toHaveProperty('with_treatment');
    const on = { ...s, withTreatment: true };
    expect(buildBody(on, derive(on, opts, 14), ctx).with_treatment).toBe(true);
    // A new guest type brings its own default.
    const rest = { ...s, guestType: 'rest' as const };
    expect(buildBody(rest, derive(rest, opts, 14), ctx).with_treatment).toBe(false);
  });
});
