// Referral round: «when» helper, doctor-desk lists, referral payloads and the old-server fallback plan.
import MockAdapter from 'axios-mock-adapter';
import i18n from '@/i18n';
import { apiClient } from '@/api/client';
import { referMany } from '../../api/mutations';
import type { Appointment } from '../../types';
import { apptDateTime, apptTime, hasTime, isQueue, QUEUE, sortVisits } from '../apptWhen';
import { isDoctorOnly, needsFirstExam, splitDesk } from '../doctorDesk';
import { buildTargets, outcomeKind, planFallback, targetKey } from '../referrals';

const t = i18n.t.bind(i18n);
const appt = (over: Partial<Appointment>): Appointment => ({
  id: 1, stay_id: 1, guest_id: 1, specialty: null, specialty_kind: null, doctor: null, scheduled_at: '2026-12-10T10:30:00', duration_min: 20,
  status: 'scheduled', nurse_notified_at: null, finished_at: null, ...over,
});

beforeAll(async () => { await i18n.changeLanguage('uz-Latn'); });

describe('when of an appointment', () => {
  it('a missing has_time (old server) means a timed visit', () => {
    expect(hasTime({})).toBe(true);
    expect(hasTime({ has_time: true })).toBe(true);
    expect(hasTime({ has_time: false })).toBe(false);
    expect(apptTime(appt({}), t)).toBe('10:30');
  });
  it('a queued visit never prints its clock time', () => {
    const q = appt({ has_time: false, scheduled_at: '2026-12-10T00:00:07' });
    expect(apptTime(q, t)).toBe("Navbat bo‘yicha");
    expect(apptDateTime(q, t)).toBe("10.12.2026, navbat bo‘yicha");
    expect(apptDateTime(q, t)).not.toMatch(/\d\d:\d\d/);
    expect(apptDateTime(appt({}), t)).toBe('10.12.2026 10:30');
  });
  it('timed visits go first by time, queued ones after them in order', () => {
    const list = [
      appt({ id: 1, has_time: false, scheduled_at: '2026-12-10T00:00:02' }),
      appt({ id: 2, scheduled_at: '2026-12-10T11:00:00' }),
      appt({ id: 3, has_time: false, scheduled_at: '2026-12-10T00:00:01' }),
      appt({ id: 4, scheduled_at: '2026-12-10T09:00:00' }),
    ];
    expect(sortVisits(list).map((a) => a.id)).toEqual([4, 2, 3, 1]);
  });
  it('the queue marker is its own value', () => {
    expect(isQueue(QUEUE)).toBe(true);
    expect(isQueue('2026-12-10T10:00:00')).toBe(false);
  });
});

describe('doctor desk lists', () => {
  const mine = (over = {}) => ({ stay_id: 5, guest: { id: 9, full_name: 'Aliyev Vali' }, room: { id: 1, number: '12' }, can_start_exam: true, has_exam: false, next_appointment: null, ...over });
  it('only a doctor-only person gets the desk as home', () => {
    expect(isDoctorOnly({ sanatorium_roles: ['doctor'] } as never)).toBe(true);
    expect(isDoctorOnly({ sanatorium_roles: ['doctor', 'nurse'] } as never)).toBe(false);
    expect(isDoctorOnly({ sanatorium_roles: [] } as never)).toBe(false);
  });
  it('first exam = in-house guest who may start, has no exam and no visit', () => {
    expect(needsFirstExam(mine() as never)).toBe(true);
    expect(needsFirstExam(mine({ has_exam: true }) as never)).toBe(false);
    expect(needsFirstExam(mine({ next_appointment: { id: 1, scheduled_at: 'x' } }) as never)).toBe(false);
    expect(needsFirstExam(mine({ can_start_exam: false }) as never)).toBe(false);
  });
  it('queue, seen and mine are split; first-exam guests only on today', () => {
    const a = [
      appt({ id: 1, status: 'done', guest: { id: 1, full_name: 'Karimov' } }),
      appt({ id: 2, status: 'scheduled', guest: { id: 2, full_name: 'Aliyev A' } }),
      appt({ id: 3, status: 'cancelled' }),
    ];
    const r = splitDesk(a, [mine(), mine({ stay_id: 6, has_exam: true })] as never, '', true);
    expect(r.queue.map((x) => x.id)).toEqual([2]);
    expect(r.seen.map((x) => x.id)).toEqual([1]);
    expect(r.mine).toHaveLength(2);
    expect(r.first.map((g) => g.stay_id)).toEqual([5]);
    expect(splitDesk(a, [mine()] as never, '', false).first).toEqual([]);
    expect(splitDesk(a, [], 'karim', true).queue).toEqual([]);
  });
});

describe('referral payload', () => {
  it('a queued target carries no scheduled_at; a timed one does', () => {
    expect(buildTargets([
      { key: 'd3', doctorId: 3 },
      { key: 'd4', doctorId: 4, at: '2026-12-10T11:00:00' },
      { key: 's2', specialtyId: 2 },
    ])).toEqual([{ doctor_staff_id: 3 }, { doctor_staff_id: 4, scheduled_at: '2026-12-10T11:00:00' }, { specialty_id: 2 }]);
    expect(targetKey({ doctorId: 3 })).toBe('d3');
    expect(targetKey({ specialtyId: 2 })).toBe('s2');
  });
  it('old server: only timed targets can go', () => {
    const p = planFallback([{ doctor_staff_id: 3 }, { doctor_staff_id: 4, scheduled_at: 'x' }]);
    expect(p.timed).toHaveLength(1);
    expect(p.queued).toHaveLength(1);
    expect(outcomeKind({ sent: 1, skipped: 1, oldServer: true })).toBe('partial');
    expect(outcomeKind({ sent: 0, skipped: 2, oldServer: true })).toBe('none');
    expect(outcomeKind({ sent: 2, skipped: 0, oldServer: false })).toBe('ok');
  });
});

describe('referMany', () => {
  const mock = new MockAdapter(apiClient);
  afterEach(() => mock.reset());
  it('posts all targets and the shared note to /referrals', async () => {
    mock.onPost('sanatorium/appointments/7/referrals').reply(200, [{ id: 1 }, { id: 2 }]);
    const out = await referMany({ id: 7, targets: [{ doctor_staff_id: 3 }, { doctor_staff_id: 4 }], referral_note: 'x' });
    expect(out).toEqual({ sent: 2, skipped: 0, oldServer: false });
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ targets: [{ doctor_staff_id: 3 }, { doctor_staff_id: 4 }], referral_note: 'x' });
  });
  it('404 without a code: falls back to /refer one by one for timed targets only', async () => {
    mock.onPost('sanatorium/appointments/7/referrals').reply(404, { detail: 'Not Found' });
    mock.onPost('sanatorium/appointments/7/refer').reply(200, {});
    const out = await referMany({ id: 7, targets: [{ doctor_staff_id: 3 }, { doctor_staff_id: 4, scheduled_at: '2026-12-10T11:00:00' }], referral_note: 'n' });
    expect(out).toEqual({ sent: 1, skipped: 1, oldServer: true });
    const refer = mock.history.post.filter((r) => r.url!.endsWith('/refer'));
    expect(refer).toHaveLength(1);
    expect(JSON.parse(refer[0]!.data)).toEqual({ doctor_staff_id: 4, scheduled_at: '2026-12-10T11:00:00', duration_min: 20, referral_note: 'n' });
  });
  it('a business error (409 already_referred) is not an old server', async () => {
    mock.onPost('sanatorium/appointments/7/referrals').reply(409, { detail: { code: 'already_referred' } });
    await expect(referMany({ id: 7, targets: [{ doctor_staff_id: 3 }] })).rejects.toBeTruthy();
    expect(mock.history.post).toHaveLength(1);
  });
});
