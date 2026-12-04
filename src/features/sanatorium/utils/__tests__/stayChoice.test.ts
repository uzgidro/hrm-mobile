import { callWithChoice, choiceOptions, parseChoiceError, runBulkWithChoice, type ChoiceAsk } from '../stayChoice';

const err = (code: string, params: Record<string, unknown>) => ({ response: { status: 409, data: { detail: { code, params, message: 'x' } } } });
const late = err('late_arrival', {
  planned_from: '2026-12-01', missed_nights: 3, can_move: true, stays: [{ stay_id: 1, name: 'Ali', planned_from: '2026-12-01', missed_nights: 3 }],
  amount_now: '900000.00', amount_if_today: '600000.00',
});
const over = err('overstay', { planned_to: '2026-12-02', extra_nights: 2, stays: [], amount_now: '500000.00', extra_amount: '200000.00' });

describe('parseChoiceError', () => {
  it('reads a late arrival with money', () => {
    expect(parseChoiceError(late)).toEqual({
      kind: 'late', date: '2026-12-01', nights: 3, canMove: true, names: ['Ali'], count: 1, amountNow: '900000.00', amountAlt: '600000.00',
    });
  });
  it('reads an overstay and tolerates missing money (room keeper)', () => {
    const q = parseChoiceError(err('overstay', { planned_to: '2026-12-02', extra_nights: 2 }))!;
    expect(q).toMatchObject({ kind: 'overstay', date: '2026-12-02', nights: 2, amountNow: null, amountAlt: null, canMove: true });
    expect(parseChoiceError(over)!.amountAlt).toBe('200000.00');
  });
  it('ignores every other error', () => {
    expect(parseChoiceError(err('use_early_leave', {}))).toBeNull();
    expect(parseChoiceError(new Error('boom'))).toBeNull();
  });
});

describe('choiceOptions', () => {
  it('late: today + booked, today hidden when the booking cannot move', () => {
    const q = parseChoiceError(late)!;
    expect(choiceOptions(q).map((o) => [o.id, o.body, o.amount])).toEqual([
      ['today', { start: 'today' }, '600000.00'],
      ['booked', { start: 'booked' }, '900000.00'],
    ]);
    expect(choiceOptions({ ...q, canMove: false }).map((o) => o.id)).toEqual(['booked']);
  });
  it('overstay: extend true / false', () => {
    const o = choiceOptions(parseChoiceError(over)!);
    expect(o.map((x) => x.body)).toEqual([{ extend: true }, { extend: false }]);
    expect(o[0]!.amount).toBe('200000.00');
  });
});

describe('callWithChoice', () => {
  it('asks on 409 and repeats with the chosen body', async () => {
    const call = jest.fn().mockRejectedValueOnce(late).mockResolvedValueOnce('ok');
    const ask = jest.fn(async (_q: ChoiceAsk) => ({ start: 'booked' as const }));
    await expect(callWithChoice(call, ask)).resolves.toBe('ok');
    expect(call.mock.calls).toEqual([[{}], [{ start: 'booked' }]]);
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('resolves null when cancelled and rethrows other errors', async () => {
    await expect(callWithChoice(() => Promise.reject(over), async () => null)).resolves.toBeNull();
    const other = err('room_full', {});
    await expect(callWithChoice(() => Promise.reject(other), async () => ({}))).rejects.toBe(other);
  });
  it('does not ask when the first call passes', async () => {
    const ask = jest.fn();
    await expect(callWithChoice(async () => 1, ask)).resolves.toBe(1);
    expect(ask).not.toHaveBeenCalled();
  });
});

describe('runBulkWithChoice', () => {
  it('asks once for all late rows and retries only them', async () => {
    const act = jest.fn(async (id: number, b: { start?: string }) => {
      if (id === 2 && !b.start) throw late;
      if (id === 3 && !b.start) throw late;
      if (id === 4) throw err('room_full', {});
      return id;
    });
    const ask = jest.fn(async (_q: ChoiceAsk) => ({ start: 'today' as const }));
    const res = await runBulkWithChoice([1, 2, 3, 4], act, () => 'bad', ask);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0]).toMatchObject({ count: 2, amountNow: null });
    expect(res.ok.sort()).toEqual([1, 2, 3]);
    expect(res.failed).toEqual([{ id: 4, error: 'bad' }]);
  });
  it('reports the late rows as failed when the dialog is cancelled', async () => {
    const res = await runBulkWithChoice([1, 2], async (id) => { if (id === 2) throw late; return id; }, () => 'late', async () => null);
    expect(res.ok).toEqual([1]);
    expect(res.cancelled).toEqual([2]);
    expect(res.failed).toEqual([{ id: 2, error: 'late' }]);
  });
});
