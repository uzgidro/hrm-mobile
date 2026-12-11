import type { Appointment } from '../../types';
import type { MyPhrase, MyProcedure } from '../../types2';
import { aheadLine, calledTime, canCallRow, callToast, canPostpone, nextToCall } from '../queueCall';
import { appendPhrase, buildBulk, canSavePhrase, filterByText, phraseChips } from '../ownLists';
import { fmtChange, fmtMoney, trendOf } from '../weekly';

const a = (id: number, over: Partial<Appointment> = {}): Appointment =>
  ({ id, stay_id: id, guest_id: id, specialty: null, specialty_kind: null, doctor: null, scheduled_at: '2026-12-11T00:00:00', has_time: false, duration_min: 20, status: 'scheduled', nurse_notified_at: null, finished_at: null, ...over }) as Appointment;

describe('queue call helpers', () => {
  it('next = a timed visit whose time has come, then the first queued guest in line; later bookings are never picked', () => {
    const now = new Date('2026-12-11T09:00:00');
    const timed = a(1, { has_time: true, scheduled_at: '2026-12-11T09:04:00' });
    const later = a(7, { has_time: true, scheduled_at: '2026-12-11T09:30:00' });
    const calledQ = a(2, { queue_ahead: 0, called_at: '2026-12-11T10:42:00' });
    const q3 = a(3, { queue_ahead: 1 });
    expect(nextToCall([later, calledQ, q3, timed], now)?.id).toBe(1);
    expect(nextToCall([later, calledQ, q3], now)?.id).toBe(3);
    expect(nextToCall([later, a(4)], now)).toBeNull();
    expect(nextToCall([a(6, { status: 'done', queue_ahead: 0 })], now)).toBeNull();
    // a guest who is not settled is skipped and has no per-row call
    expect(nextToCall([a(8, { queue_ahead: 0, in_house: false }), q3], now)?.id).toBe(3);
    expect(canCallRow(a(8, { in_house: false }))).toBe(false);
  });
  it('postpone only for a called queued open visit', () => {
    expect(canPostpone(a(1, { called_at: '2026-12-11T10:42:00' }))).toBe(true);
    expect(canPostpone(a(1))).toBe(false);
    expect(canPostpone(a(1, { has_time: true, called_at: '2026-12-11T10:42:00' }))).toBe(false);
    expect(canPostpone(a(1, { status: 'done', called_at: '2026-12-11T10:42:00' }))).toBe(false);
  });
  it('the toast follows who could be told', () => {
    expect(callToast({ guest_reached: true, nurse_told: true })).toBe('reached');
    expect(callToast({ guest_reached: false, nurse_told: true })).toBe('nurse');
    expect(callToast({ guest_reached: false, nurse_told: false })).toBe('nobody');
    expect(callToast(undefined)).toBe('nobody');
  });
  it('the nurse line shows nothing when the server sent neither field', () => {
    expect(aheadLine(a(1))).toBeNull();
    expect(aheadLine(a(1, { queue_ahead: null }))).toBeNull();
    expect(aheadLine(a(1, { queue_ahead: 0 }))).toEqual({ kind: 'first' });
    expect(aheadLine(a(1, { queue_ahead: 2 }))).toEqual({ kind: 'ahead', n: 2 });
    expect(aheadLine(a(1, { queue_ahead: 2, called_at: '2026-12-11T10:42:00' }))).toMatchObject({ kind: 'called' });
    expect(aheadLine(a(1, { queue_ahead: 2, status: 'done' }))).toBeNull();
    expect(calledTime(a(1))).toBeNull();
  });
});

const ph = (id: number, field: MyPhrase['field'], text: string, used: number): MyPhrase => ({ id, field, text, used_count: used });
describe('own lists', () => {
  it('chips: most used first, six visible, the rest behind «more»', () => {
    const all = Array.from({ length: 8 }, (_, i) => ph(i + 1, 'complaint', `t${i}`, i)).concat([ph(99, 'diagnosis', 'x', 50)]);
    const r = phraseChips(all, 'complaint', false);
    expect(r.shown.map((p) => p.id)).toEqual([8, 7, 6, 5, 4, 3]);
    expect(r.more).toBe(2);
    expect(phraseChips(all, 'complaint', true).shown).toHaveLength(8);
    expect(phraseChips(null, 'complaint', false)).toEqual({ shown: [], more: 0 });
  });
  it('a tap appends the sentence and respects the length limit', () => {
    expect(appendPhrase('', ' Bosh og‘rig‘i. ')).toBe('Bosh og‘rig‘i.');
    expect(appendPhrase('Yo‘tal. ', 'Isitma.')).toBe('Yo‘tal. Isitma.');
    expect(appendPhrase('abc', 'defgh', 6)).toBe('abc');
  });
  it('saving a phrase: long enough and not saved yet', () => {
    const all = [ph(1, 'complaint', 'Bosh og‘rig‘i', 0)];
    expect(canSavePhrase('Bosh og‘rig‘i', all, 'complaint')).toBe(false);
    expect(canSavePhrase('Bosh og‘rig‘i', all, 'diagnosis')).toBe(true);
    expect(canSavePhrase(' a ', all, 'complaint')).toBe(false);
  });
  it('search matches a part of the text', () => {
    expect(filterByText([{ n: 'Massaj' }, { n: 'Vanna' }], 'MAS', (r) => r.n)).toEqual([{ n: 'Massaj' }]);
  });
});

const pre = (id: number, name: string): MyProcedure => ({ id, name, sessions_total: 5, time_text: '09:00', place: null, notes: null, used_count: 0 });
describe('bulk procedures', () => {
  const list = [pre(1, 'Massaj'), pre(2, 'Vanna')];
  it('ticked rows with their own sessions plus the typed one', () => {
    const r = buildBulk(list, { 1: { sessions: '7' } }, { name: 'Ingalyatsiya', sessions: '3', remember: true }, '2026-12-11');
    expect(r.error).toBeNull();
    expect(r.items).toEqual([
      { preset_id: 1, name: 'Massaj', sessions_total: 7, start_date: '2026-12-11', time_text: '09:00' },
      { name: 'Ingalyatsiya', sessions_total: 3, start_date: '2026-12-11', remember: true },
    ]);
  });
  it('empty, bad sessions and a too short typed name are errors', () => {
    expect(buildBulk(list, {}, null, 'd').error).toBe('none');
    expect(buildBulk(list, { 1: { sessions: '0' } }, null, 'd').error).toBe('sessions');
    expect(buildBulk(list, {}, { name: 'x', sessions: '5', remember: true }, 'd').error).toBe('name');
    expect(buildBulk(list, {}, { name: '', sessions: '5', remember: true }, 'd').error).toBe('none');
  });
});

describe('weekly', () => {
  it('trend, change text and money', () => {
    expect(trendOf(null)).toBe('none');
    expect(trendOf(0)).toBe('flat');
    expect(trendOf(-2)).toBe('down');
    expect(fmtChange(12.54, '%')).toBe('+12,5%');
    expect(fmtChange(-3, 'pt', 'b.p.')).toBe('−3 b.p.');
    expect(fmtChange(null, '%')).toBe('');
    expect(fmtMoney('12300000')).toBe('12,3 mln');
    expect(fmtMoney(850000)).toBe('850 000');
  });
});
