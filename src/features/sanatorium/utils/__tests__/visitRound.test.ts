// 2026-12-17 round, the rules without a screen: «when» and «who» of a treatment, the bulk body, drafts of two origins.
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import type { Unsent } from '@/lib/unsent';
import { prescribeBulk, saveMyProcedure } from '../../api/care2';
import type { Appointment } from '../../types';
import type { BulkItem, MyProcedure, VisitDraftRow } from '../../types2';
import { buildBulk, isTimed, planEmpty, planOf, planTime, type TypedItem } from '../ownLists';
import { procLine, procTime, procWho } from '../procWhen';
import { joinDraft, mergeDrafts } from '../visitDrafts';

const t = i18n.t;
const START = '2026-12-17';
const own = (over: Partial<MyProcedure> = {}) => ({ id: 1, name: 'Parafin', sessions_total: 5, time_text: null, place: null, notes: null, used_count: 0, ...over }) as MyProcedure;
const typed = (over: Partial<TypedItem> = {}): TypedItem => ({ name: '', sessions: '5', remember: true, ...over });
const people = { specialty: (id: number) => ({ 2: 'Massaj' })[id], doctor: (id: number) => ({ 70: 'Karimova N' })[id] };

beforeAll(() => i18n.changeLanguage('uz-Latn'));

describe('when and who in a list', () => {
  it('the time, the queue, or nothing when the sessions have their own times or the treatment is over', () => {
    expect(procTime({ time_text: ' 09:00 ' }, t)).toBe('09:00');
    expect(procTime({ time_text: null, status: 'active' }, t)).toBe('Navbat bo‘yicha');
    expect(procTime({ time_text: '' }, t)).toBe('Navbat bo‘yicha');
    expect(procTime({ time_text: null, status: 'done' }, t)).toBeNull();
    expect(procTime({ time_text: null, status: 'active', sessions: [{ status: 'planned' }] }, t)).toBeNull();
    expect(procTime({ time_text: null, status: 'active', sessions: [{ status: 'missed' }] }, t)).toBe('Navbat bo‘yicha');
  });
  it('nobody is named twice', () => {
    expect(procWho({ name: 'massaj', specialty: 'Massaj', doctor: { full_name: 'Karimova N' } })).toBe('Karimova N');
    expect(procWho({ name: 'Parafin', specialty: 'Massaj', place: 'Karimova N, 3-xona', doctor: { full_name: 'Karimova N' } })).toBe('Massaj');
    expect(procWho({ name: 'Parafin' })).toBeNull();
    expect(procLine({ name: 'Parafin', specialty: 'Massaj', place: '3-xona' }, t)).toBe('Navbat bo‘yicha · 3-xona · Massaj');
  });
});

describe('the bulk body', () => {
  it('a saved treatment starts with its time, or in the queue', () => {
    expect(isTimed(planOf(own()))).toBe(false);
    expect(planTime(planOf(own({ time_text: 'ertalab' })))).toBe('ertalab');
    expect(planTime({ timed: false, time_text: '09:00' })).toBeNull();
    expect(planEmpty({ timed: true, time_text: ' ' })).toBe(true);
  });
  it('queue = no time, «a time» without one is an error', () => {
    const queue = buildBulk([own({ time_text: '09:00' })], { 1: { sessions: '5', timed: false, time_text: '09:00' } }, null, START);
    expect(queue.items[0]).not.toHaveProperty('time_text');
    expect(buildBulk([own()], { 1: { sessions: '5', timed: true, time_text: '11:15' } }, null, START).items[0]!.time_text).toBe('11:15');
    expect(buildBulk([own()], { 1: { sessions: '5', timed: true, time_text: '' } }, null, START).error).toBe('when');
  });
  it('the specialty and the specialist; without a name the specialty names the treatment', () => {
    const r = buildBulk([own()], { 1: { sessions: '5', specialtyId: 2, doctorId: 70 } }, typed({ specialtyId: 2 }), START, false, people);
    expect(r.items[0]).toMatchObject({ name: 'Parafin', specialty_id: 2, doctor_staff_id: 70 });
    expect(r.items[1]).toMatchObject({ name: 'Massaj', specialty_id: 2, remember: true });
    expect(r.items[1]).not.toHaveProperty('doctor_staff_id');
    expect(r.who).toEqual(['Massaj · Karimova N', null]);
    expect(buildBulk([], {}, typed({ specialtyId: 2 }), START).error).toBe('name');
  });
  it('the reception: no specialty, and a chosen cabinet says the time comes later', () => {
    const r = buildBulk([own({ time_text: '09:00' })], { 1: { sessions: '5', room: 4, time: '9:30', specialtyId: 2 } }, typed({ name: 'Dush' }), START, true);
    expect(r.items[0]).toMatchObject({ time_later: true });
    expect(r.items[0]).not.toHaveProperty('time_text');
    expect(r.items[0]).not.toHaveProperty('specialty_id');
    expect(r.wishes[0]).toEqual({ room_id: 4, per_day: 1, preferred_time: '09:30' });
    expect(r.items[1]).not.toHaveProperty('time_later');
  });
});

describe('a server that knows no specialties', () => {
  const refusal = { detail: [{ type: 'extra_forbidden', loc: ['body', 'items', 0, 'specialty_id'] }] };
  const items: BulkItem[] = [{ name: 'Parafin', sessions_total: 5, start_date: START, specialty_id: 2, notes: 'Bel' }, { name: 'Dush', sessions_total: 3, start_date: START }];
  let mock: MockAdapter;
  beforeEach(() => { mock = new MockAdapter(apiClient); });
  afterEach(() => mock.restore());
  const bodies = (m: 'post' | 'put', url: string) => mock.history[m].filter((r) => r.url === url).map((r) => JSON.parse(r.data));

  it('bulk: resent in words; the route missing too: one by one, in words', async () => {
    mock.onPost('sanatorium/procedures/bulk').replyOnce(422, refusal).onPost('sanatorium/procedures/bulk').reply(200, []);
    await prescribeBulk({ stay_id: 1, items, who: ['Kim bajaradi: Massaj', null] });
    expect(bodies('post', 'sanatorium/procedures/bulk')[1].items).toEqual([{ name: 'Parafin', sessions_total: 5, start_date: START, notes: 'Kim bajaradi: Massaj\nBel' }, items[1]]);
    mock.reset();
    mock.onPost('sanatorium/procedures/bulk').reply(404, { detail: 'Not Found' });
    mock.onPost('sanatorium/procedures').reply(200, { id: 1 });
    await prescribeBulk({ stay_id: 1, items, who: ['Kim bajaradi: Massaj', null] });
    expect(bodies('post', 'sanatorium/procedures').map((b) => b.notes)).toEqual(['Kim bajaradi: Massaj\nBel', undefined]);
  });
  it('a refusal with another reason is not resent', async () => {
    mock.onPost('sanatorium/procedures/bulk').reply(409, { detail: { code: 'specialty_no_staff' } });
    await expect(prescribeBulk({ stay_id: 1, items })).rejects.toMatchObject({ response: { status: 409 } });
    expect(mock.history.post).toHaveLength(1);
  });
  it('the own list: the same', async () => {
    mock.onPut('sanatorium/my-procedures/4').replyOnce(422, { detail: [{ type: 'extra_forbidden', loc: ['body', 'specialty_id'] }] }).onPut('sanatorium/my-procedures/4').reply(200, {});
    await saveMyProcedure({ id: 4, body: { name: 'Parafin', sessions_total: 5, time_text: null, place: null, notes: null, specialty_id: 2 }, who: 'Kim bajaradi: Massaj' });
    expect(bodies('put', 'sanatorium/my-procedures/4')[1]).toEqual({ name: 'Parafin', sessions_total: 5, time_text: null, place: null, notes: 'Kim bajaradi: Massaj' });
  });
});

describe('drafts of two origins', () => {
  const none = { complaint: '', diagnosis: '', recommendation: '' };
  it('the server’s text goes into untouched fields and never replaces what is being typed', () => {
    expect(joinDraft(none, none, { complaint: 'a', diagnosis: null, recommendation: 'c' })).toEqual({ complaint: 'a', diagnosis: '', recommendation: 'c' });
    expect(joinDraft(none, { ...none, complaint: 'yangi' }, { complaint: 'eski', diagnosis: 'd', recommendation: null })).toEqual({ complaint: 'eski yangi', diagnosis: 'd', recommendation: '' });
  });
  const row = (id: number, draft_at: string) => ({ id, guest_id: id + 10, scheduled_at: '2026-12-15T09:00:00', room_number: '204', guest: { id: id + 10, full_name: `Server ${id}` }, draft_at }) as unknown as VisitDraftRow;
  const local = (id: number, over: Partial<Unsent> = {}) => ({ id: `draft|sanatorium|visit:${id}`, kind: 'draft', key: `sanatorium|visit:${id}`, value: none, title: `Local ${id}`, at: Date.parse('2026-12-17T12:00:00'), about: { guest_id: id + 10, scheduled_at: '2026-12-17T09:00:00' }, ...over }) as Unsent;
  it('every visit once, the newest first, finished ones left out', () => {
    const r = mergeDrafts([row(1, '2026-12-15T10:00:00'), row(2, '2026-12-16T10:00:00'), row(3, '2026-12-16T11:00:00')], [local(1), local(3, { ready: true }), local(4)]);
    expect(r.map((x) => x.id).sort()).toEqual([1, 2, 4]);
    expect(r[2]!.id).toBe(2);
    expect(r.find((x) => x.id === 1)).toMatchObject({ name: 'Local 1', guest_id: 11 });
  });
  it('an older server (null) and a draft of an older app version: found in the list of the day, or left out', () => {
    expect(mergeDrafts(null, [local(5, { about: undefined })])).toEqual([]);
    expect(mergeDrafts(null, [local(5, { about: undefined })], [row(5, '') as unknown as Appointment])).toHaveLength(1);
  });
});
