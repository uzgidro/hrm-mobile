import type { DoctorDay } from '../../types2';
import { canMoveOn, courseTurn, looksAbsent, nextTreat, treatsNotCome, treatsOf } from '../treatLine';

const now = new Date('2026-12-17T09:30:00');
const D = '2026-12-17';
const at = (h: string) => `${D}T${h}:00`;
const line = { called_at: null, late_from: null, expected_at: null, in_house: true };
const course = (id: number, over: object = {}) => ({ id, guest_id: id, guest: { id, full_name: `G${id}` }, name: 'Massaj', time_text: null, done_today: false, missed_today: false, ...line, ...over }) as unknown as DoctorDay['courses'][number];
const session = (id: number, h: string, over: object = {}) => ({ id, guest_id: id, guest: { id, full_name: `S${id}` }, procedure_name: 'Massaj', starts_at: at(h), status: 'planned', ...line, ...over }) as unknown as DoctorDay['sessions'][number];
const day = (sessions: unknown[], courses: unknown[]) => treatsOf({ date: D, sessions, courses } as DoctorDay);
const next = (s: unknown[], c: unknown[]) => { const x = nextTreat(day(s, c), now); return x && `${x.kind}-${x.id}`; };

describe('the line of treatments', () => {
  it('an hour in words, and a guest sent to the end, stand in the queue', () => {
    expect(courseTurn(course(1, { time_text: '9:05' }), D).at).toBe(at('09:05'));
    expect(courseTurn(course(1, { time_text: 'ertalab' }), D).at).toBeNull();
    expect(courseTurn(course(1, { time_text: '09:05', queued: true }), D).at).toBeNull();
  });
  it('next: the time that has come, the queue in its order, then a later time', () => {
    expect(next([session(1, '11:00'), session(2, '09:34')], [course(3)])).toBe('session-2');
    expect(next([session(1, '11:00')], [course(3), course(4)])).toBe('course-3');
    expect(next([session(1, '11:00')], [course(5, { time_text: '10:30' })])).toBe('course-5');
    expect(next([session(1, '09:00', { called_at: at('09:20') }), session(2, '09:00', { status: 'done' })], [course(3, { done_today: true }), course(4, { missed_today: true }), course(5, { in_house: false })])).toBeNull();
    // An older server has no line of treatments.
    expect(next([], [course(3, { late_from: undefined })])).toBeNull();
  });
  it('«did not come» is offered after a call or when the hour is past', () => {
    const can = (c: unknown) => canMoveOn(day([], [c])[0]!, now);
    expect(can(course(1))).toBe(false);
    expect(can(course(1, { called_at: at('09:29') }))).toBe(true);
    expect(can(course(1, { time_text: '09:00' }))).toBe(true);
    expect(can(course(1, { time_text: '10:00' }))).toBe(false);
    expect(can(course(1, { time_text: '09:00', late_from: undefined }))).toBe(false);
  });
  it('evidence of absence: moved once, or ten minutes after the call or the hour; waiting in the queue is none', () => {
    const t = (x: object) => looksAbsent({ at: null, ...x }, now);
    expect(t({})).toBe(false);
    expect(t({ late_from: at('08:00') })).toBe(true);
    expect(t({ called_at: at('09:25') })).toBe(false);
    expect(t({ called_at: at('09:20') })).toBe(true);
    expect(t({ at: at('09:25') })).toBe(false);
    expect(t({ at: at('09:20') })).toBe(true);
    // Called before the agreed time: the hour counts; a new hour after a miss is judged like any other.
    expect(t({ at: at('09:25'), called_at: at('09:00') })).toBe(false);
    expect(t({ at: at('10:00'), late_from: at('08:00') })).toBe(false);
  });
  it('who may be marked: everybody open whose hour is not ahead', () => {
    expect(treatsNotCome(day([session(1, '09:00'), session(2, '10:00')], [course(3), course(4, { missed_today: true }), course(5, { late_from: undefined })]), now).map((x) => x.id)).toEqual([1, 3]);
  });
});
