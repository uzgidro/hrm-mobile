// Second part of round 2026-12-17, pure logic and requests: the sex a name tells, rooms by type and sex, late guests,
// clearing the debt at the check-out (a new server and an older one).
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import i18n from '@/i18n';
import type { ArrivalOptions, OptionRoom } from '../../simple/types';
import { roomTypes, sexOfGridRoom, suggestRoom } from '../../simple/rooms';
import { SettleFailed, settleCheckOut, settleEarlyLeave } from '../../simple/settle';
import { derive, emptyState, mixedGroup, newMember, partyParams, renamed, type WizState } from '../../simple/wizard/state';
import type { Appointment } from '../../types';
import { queueBoardUrl } from '../guests';
import { calledAhead, canPostpone, movedText, nextToCall, notCome } from '../queueCall';
import { sanErrorInfo, sanErrorMessage } from '../sanatorium';
import { splitDesk } from '../doctorDesk';
import { sexOfName } from '../sexOfName';

describe('sexOfName (the same answers as the server)', () => {
  it.each([
    ['Karimova Nilufar', 'f'], ['Karimov Ali Valiyevich', 'm'], ['Karimov Aziza Valiyevna', 'f'], ['Каримова Нилуфар', 'f'],
    ['Aliyev Vali Karim o‘g‘li', 'm'], ["Aliyev Vali Karim o'g'li", 'm'], ['Alimova Zilola Karim qizi', 'f'], ['Алиев Вали Карим ўғли', 'm'],
    ['Соловьёва Анна', 'f'], ['Tosh Bek', ''], ['', ''],
  ])('%s -> %s', (name, sex) => expect(sexOfName(name)).toBe(sex));
});

const room = (id: number, over: Partial<OptionRoom> = {}): OptionRoom => ({ id, number: String(id), capacity: 2, free_beds: 2, fits: true, ready: true, ...over });
const opts = (rooms: OptionRoom[], suggested: number | null): ArrivalOptions => ({ rooms, suggested_room_id: suggested, doctors: [], suggested_doctor_id: null, suggested_exam_at: null, nurses: [], suggested_nurse_id: null, diets: [], default_diet_id: null, packages: [], exam_required: false, warnings: [] });

describe('rooms by type', () => {
  const list = [room(1, { room_type: 'Standart' }), room(2, { room_type: 'Lyuks ', fits: false }), room(3, { room_type: 'lyuks' }), room(4)];
  it('types once each; the offer follows the type in the server order', () => {
    expect(roomTypes(list)).toEqual(['Lyuks', 'Standart']);
    expect(suggestRoom(opts(list, 1), undefined, 1)).toBe(1);
    expect(suggestRoom(opts(list, 1), 'Standart', 1)).toBe(1);
    expect(suggestRoom(opts(list, 1), 'Lyuks', 1)).toBe(3);
    expect(suggestRoom(opts([room(1, { room_type: 'Standart' }), room(2, { room_type: 'Lyuks', fits: false })], 1), 'Lyuks', 1)).toBeNull();
  });
  it('the wizard takes the offered room of the type; a booking moves only when there is one', () => {
    const s = { ...emptyState('2026-12-17'), roomType: 'Lyuks' };
    expect(derive(s, opts(list, 1), 14).roomId).toBe(3);
    const booked: WizState = { ...s, source: 'stay', base: { start: s.start, end: s.end, guestType: 'treatment', roomId: 1, packageId: '', organizationId: '', doctorId: null, nurseId: '' } };
    const own = { ...opts([room(1, { room_type: 'Standart', own: 1 }), list[2]!], 1), rooms_assigned: true };
    expect(derive(booked, own, 14)).toMatchObject({ roomId: 3, keepsRooms: false, lostRoom: false });
    expect(derive({ ...booked, roomType: 'Standart' }, own, 14)).toMatchObject({ roomId: 1, keepsRooms: true });
    expect(derive({ ...booked, roomType: 'Suite' }, own, 14)).toMatchObject({ roomId: 1, keepsRooms: true });
  });
});

describe('who shares a room', () => {
  it('the party is told to the server: letters of new adults, cards of known guests, «group»', () => {
    const base = emptyState('2026-12-17');
    const s: WizState = {
      ...base, kind: 'group',
      members: [newMember({ full_name: 'Karimova Nilufar' }), newMember({ full_name: 'Tosh Bek', gender: 'm' }), newMember({ full_name: 'Aliyev Ali', birth_date: '2020-01-01' }), newMember({ guest_id: 77, full_name: 'Known', locked: true })],
    };
    expect(partyParams(s, 14)).toEqual({ sexes: 'fm', guest_ids: '77', family: false });
    expect(mixedGroup(s, 14)).toBe(true);
    expect(mixedGroup({ ...s, kind: 'family' }, 14)).toBe(false);
    expect(partyParams(base, 14)).toEqual({});
    expect(partyParams({ ...s, source: 'stay' }, 14)).toEqual({});
  });
  it('the sex follows the name until it is chosen by hand', () => {
    expect(renamed(newMember(), 'Karimova Nilufar')).toEqual({ full_name: 'Karimova Nilufar', gender: 'f' });
    expect(renamed(newMember({ gender: 'm', genderByHand: true }), 'Karimova Nilufar')).toEqual({ full_name: 'Karimova Nilufar' });
  });
  it('the occupancy grid: guests of those nights only, children left out', () => {
    const st = (full_name: string, over = {}) => ({ stay_id: 1, guest: { id: 1, full_name, ...over }, planned_from: '2026-12-10', planned_to: '2026-12-20', status: 'checked_in' as const });
    expect(sexOfGridRoom({ stays: [st('Karimova A')] }, '2026-12-17', '2026-12-25')).toBe('f');
    expect(sexOfGridRoom({ stays: [st('Karimova A')] }, '2026-12-20', '2026-12-25')).toBeNull();
    expect(sexOfGridRoom({ stays: [st('Karimova A'), st('Karimov B')] }, '2026-12-17', '2026-12-25')).toBe('mf');
    expect(sexOfGridRoom({ stays: [st('Karimova A'), st('Karimov B', { birth_date: '2020-01-01' })] }, '2026-12-17', '2026-12-25')).toBe('f');
  });
  it('the refusal is explained by who lives there', async () => {
    await i18n.changeLanguage('uz-Latn');
    const err = (code: string, params = {}) => ({ response: { status: 409, data: { detail: { code, params } } } });
    expect(sanErrorMessage(err('room_other_sex', { room_number: '12', sex: 'f', guests: ['Karimova N', 'Aliyeva Z'], name: 'Aliyev V' }))).toMatch(/^12-xonada ayol turadi \(Karimova N, Aliyeva Z\)/);
    expect(sanErrorMessage(err('room_other_sex', { room_number: '12', sex: 'm', guests: ['Karimov N'], name: 'X' }))).toMatch(/erkak turadi/);
    expect(sanErrorMessage(err('room_other_sex'))).toMatch(/boshqa jinsdagi/);
    expect(sanErrorMessage(err('party_mixed_sex', { room_number: '12', guests: ['A', 'B'] }))).toMatch(/faqat oila/);
  });
});

const a = (id: number, over: Partial<Appointment> = {}): Appointment =>
  ({ id, stay_id: id, guest_id: id, scheduled_at: '2026-12-17T08:00:00', has_time: false, queue_ahead: 0, in_house: true, duration_min: 20, status: 'scheduled', late_from: null, started_at: null, ...over }) as Appointment;
const now = new Date('2026-12-17T09:30:00');
const at = (hm: string, over: Partial<Appointment> = {}) => ({ has_time: true, queue_ahead: null, scheduled_at: `2026-12-17T${hm}:00`, ...over });

describe('late guests', () => {
  it('next: time that has come, the line, then the earliest later visit; nobody who is inside', () => {
    expect(nextToCall([a(1, at('09:34')), a(2)], now)?.id).toBe(1);
    expect(nextToCall([a(1, at('10:00')), a(2)], now)?.id).toBe(2);
    const later = nextToCall([a(1, at('10:00')), a(3, at('11:00'))], now)!;
    expect(later.id).toBe(1);
    expect(calledAhead(later, now)).toBe('10:00');
    expect(calledAhead(a(1, at('09:34')), now)).toBeNull();
    expect(nextToCall([a(1, at('09:00', { started_at: '2026-12-17T09:05:00' }))], now)).toBeNull();
    expect(nextToCall([a(1, at('10:00', { in_house: false })), a(2, { ...at('10:00'), scheduled_at: '2026-12-18T10:00:00' })], now)).toBeNull();
    // an older server cannot take an early call back
    expect(nextToCall([a(1, at('10:00', { late_from: undefined }))], now)).toBeNull();
  });
  it('«kelmadi»: a called visit or one whose time has passed; with a time only on a server that knows late guests', () => {
    expect(canPostpone(a(1, at('09:00')), now)).toBe(true);
    expect(canPostpone(a(1, at('10:00')), now)).toBe(false);
    expect(canPostpone(a(1, at('10:00', { called_at: '2026-12-17T09:25:00' })), now)).toBe(true);
    expect(canPostpone(a(1, at('09:00', { late_from: undefined })), now)).toBe(false);
  });
  it('where the guest went is said in words', async () => {
    await i18n.changeLanguage('uz-Latn');
    const t = i18n.t.bind(i18n);
    const m = { name: 'Aliyev V', has_time: true, scheduled_at: '2026-12-17T10:00:00' };
    expect(movedText(m, t)).toBe('Aliyev V vaqtida kelmadi: 10:00 ga o‘tkazildi');
    expect(movedText({ ...m, has_time: false }, t)).toBe('Aliyev V vaqtida kelmadi: navbat oxiriga o‘tkazildi');
    expect(movedText(m, t, a(1, at('10:00')))).toBe('Aliyev V: vaqti o‘zgarmadi, 10:00');
  });
  it('who did not come: only when everybody left is late, and never on an older server', () => {
    expect(notCome([a(1), a(2, at('09:00')), a(3, { status: 'done' }), a(4, at('11:00', { in_house: false }))], undefined, now).map((x) => x.id)).toEqual([1, 2]);
    expect(notCome([a(1), a(2, at('11:00'))], undefined, now)).toEqual([]);
    expect(notCome([a(1), a(2, { started_at: '2026-12-17T09:00:00' })], undefined, now)).toEqual([]);
    expect(notCome([a(1), a(2)], (id) => id === 2, now)).toEqual([]);
    expect(notCome([a(1, { late_from: undefined })], undefined, now)).toEqual([]);
  });
  it('a missed visit is in the «seen» list', () => {
    expect(splitDesk([a(1, { status: 'missed' }), a(2, { status: 'cancelled' })], [], '', true).seen.map((x) => x.id)).toEqual([1]);
  });
});

it('the link of the corridor screen: chosen doctors and the language only when they differ', () => {
  expect(queueBoardUrl('k_1')).toMatch(/^https?:\/\/[^/]+\/sihatgoh-navbat\?key=k_1$/);
  expect(queueBoardUrl('k_1', [3, 5], 'ru')).toMatch(/\?key=k_1&doctors=3,5&lang=ru$/);
});

describe('clearing the debt at the check-out', () => {
  const mock = new MockAdapter(apiClient);
  afterEach(() => mock.reset());
  const OUT = 'sanatorium/stays/group-check-out';
  const refused = { detail: [{ type: 'extra_forbidden', loc: ['body', 'settle_debt'], msg: 'Extra inputs are not permitted' }] };
  const owed = (...s: [number, string][]) => ({ detail: { code: 'debt_exists', params: { amount: '0', stays: s.map(([stay_id, amount]) => ({ stay_id, name: `G${stay_id}`, amount })) } } });
  const bodies = (url: string) => mock.history.post.filter((r) => r.url === url).map((r) => JSON.parse(r.data as string));

  it('a new server: one request, the choice about extra nights goes with it', async () => {
    mock.onPost(OUT).reply(200, { stays: [], warnings: [] });
    await settleCheckOut({ ids: [5, 6], choice: { extend: false }, refs: new Map() });
    expect(bodies(OUT)).toEqual([{ stay_ids: [5, 6], settle_debt: true, extend: false }]);
  });
  it('an older server: exactly what it says is owed is paid, then a plain check-out', async () => {
    mock.onPost(OUT).replyOnce(422, refused).onPost(OUT).replyOnce(409, owed([5, '150000.00'], [6, '20.00'])).onPost(OUT).replyOnce(200, { stays: [], warnings: [] });
    mock.onPost('sanatorium/stays/5/payments').reply(200, {});
    mock.onPost('sanatorium/stays/6/payments').reply(200, {});
    await settleCheckOut({ ids: [5, 6], refs: new Map() });
    expect(bodies('sanatorium/stays/5/payments')[0]).toMatchObject({ amount: '150000.00' });
    expect(bodies('sanatorium/stays/6/payments')[0].client_ref).toBeTruthy();
    expect(bodies(OUT)[2]).toEqual({ stay_ids: [5, 6] });
  });
  it('a refused payment: nobody is checked out and what is left is known', async () => {
    mock.onPost(OUT).replyOnce(422, refused).onPost(OUT).replyOnce(409, owed([5, '150000.00'], [6, '20.00']));
    mock.onPost('sanatorium/stays/5/payments').reply(200, {});
    mock.onPost('sanatorium/stays/6/payments').reply(409, { detail: { code: 'duplicate_payment' } });
    const e = await settleCheckOut({ ids: [5, 6], refs: new Map() }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SettleFailed);
    expect(sanErrorInfo(e).params).toMatchObject({ amount: '20', stays: [{ stay_id: 6 }] });
    expect(bodies(OUT)).toHaveLength(2);
  });
  it('a lost connection is not a refusal: the same press repeats the same reference', async () => {
    const refs = new Map<string, string>();
    mock.onPost(OUT).replyOnce(422, refused).onPost(OUT).replyOnce(409, owed([5, '10.00']));
    mock.onPost('sanatorium/stays/5/payments').networkErrorOnce();
    const e = await settleCheckOut({ ids: [5], refs }).catch((x: unknown) => x);
    expect(e).not.toBeInstanceOf(SettleFailed);
    mock.onPost(OUT).replyOnce(422, refused).onPost(OUT).replyOnce(409, owed([5, '10.00'])).onPost(OUT).replyOnce(200, {});
    mock.onPost('sanatorium/stays/5/payments').reply(200, { replayed: true });
    await settleCheckOut({ ids: [5], refs });
    const [x, y] = bodies('sanatorium/stays/5/payments');
    expect(x.client_ref).toBe(y.client_ref);
  });
  it('no group check-out at all: the sheet is told to offer the ordinary ways', async () => {
    mock.onPost(OUT).reply(404, { detail: 'Not Found' });
    await expect(settleCheckOut({ ids: [5], refs: new Map() })).rejects.toBeInstanceOf(SettleFailed);
  });
  it('an early leave on an older server: closed first, then paid; an unpaid rest stays in the warnings', async () => {
    const url = 'sanatorium/stays/5/early-leave';
    const args = { id: 5, leave_date: '2026-12-17', reason: 'uyga', refs: new Map<string, string>() };
    mock.onPost(url).replyOnce(422, refused).onPost(url).replyOnce(200, { id: 5, warnings: [{ code: 'debt', amount: '30.00', stay_id: 5 }] });
    mock.onPost('sanatorium/stays/5/payments').replyOnce(200, {});
    expect((await settleEarlyLeave(args)).warnings).toEqual([]);
    mock.onPost(url).replyOnce(422, refused).onPost(url).replyOnce(200, { id: 5, warnings: [{ code: 'debt', amount: '30.00' }] });
    mock.onPost('sanatorium/stays/5/payments').replyOnce(500);
    expect((await settleEarlyLeave(args)).warnings).toEqual([{ code: 'debt', stay_id: 5, amount: '30.00' }]);
    mock.onPost(url).replyOnce(200, { id: 5 });
    await settleEarlyLeave({ ...args, whole_group: true });
    expect(bodies(url).at(-1)).toEqual({ leave_date: '2026-12-17', reason: 'uyga', whole_group: true, settle_debt: true });
  });
});
