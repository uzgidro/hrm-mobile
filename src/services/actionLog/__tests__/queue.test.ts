import { __resetAccessTokenCache, clearTokens, setAccessToken } from '@/api/authToken';
import {
  __queued, __resetActionQueue, endActionSession, flush, FLUSH_AT, FLUSH_MS, CAP, persistNow, setActionOwner, track,
} from '../queue';

const mockDisk = new Map<number, unknown[]>();
jest.mock('../store', () => ({
  readEvents: jest.fn(async (id: number) => JSON.parse(JSON.stringify(mockDisk.get(id) ?? []))),
  writeEvents: jest.fn((id: number, events: unknown[]) => void mockDisk.set(id, JSON.parse(JSON.stringify(events)))),
}));

const fetchMock = jest.fn();
const reply = (status: number) => fetchMock.mockResolvedValueOnce({ status });
const sent = (n = 0) => JSON.parse(fetchMock.mock.calls[n][1].body);
const auth = (n = 0) => fetchMock.mock.calls[n][1].headers.Authorization;
const tick = async () => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

beforeEach(async () => {
  jest.useFakeTimers();
  mockDisk.clear();
  __resetActionQueue();
  __resetAccessTokenCache();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ status: 204 });
  global.fetch = fetchMock as never;
  await setAccessToken('token-a');
});
afterEach(() => jest.useRealTimers());

describe('the action queue', () => {
  it('records nothing while nobody is signed in', () => {
    track('CLICK', { target: 'x' });
    expect(__queued()).toEqual([]);
  });

  it('flushes every few seconds with the token and the contract body', async () => {
    await setActionOwner(1);
    track('CLICK', { target: 'Saqlash', data: { kind: 'button' } });
    expect(fetchMock).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(FLUSH_MS);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/audit-logs\/actions$/);
    expect(auth()).toBe('Bearer token-a');
    expect(sent().source).toBe('mobile');
    expect(sent().events[0]).toEqual({ event: 'CLICK', at: expect.any(Number), page: '/', title: '', target: 'Saqlash', data: { kind: 'button' } });
    expect(__queued()).toEqual([]);
  });

  it('flushes at once when enough piled up, and caps the backlog', async () => {
    await setActionOwner(1);
    for (let i = 0; i < FLUSH_AT; i += 1) track('CLICK');
    await tick();
    expect(sent().events).toHaveLength(FLUSH_AT);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ status: 0 });
    for (let i = 0; i < CAP + 5; i += 1) track('CLICK', { target: `n${i}` });
    expect(__queued()).toHaveLength(CAP);
    expect(__queued()[0]!.target).toBe('n5');
  });

  it('keeps events on disk and sends them after a restart', async () => {
    await setActionOwner(1);
    track('CLICK', { target: 'offline' });
    persistNow();
    await tick();
    __resetActionQueue();
    await setActionOwner(1);
    await flush();
    expect(sent().events[0].target).toBe('offline');
    expect(mockDisk.get(1)).toEqual([]);
  });

  it("never sends one person's events under another's token", async () => {
    await setActionOwner(1);
    fetchMock.mockRejectedValue(new Error('offline'));
    track('CLICK', { target: 'by-a' });
    await flush();
    await setActionOwner(null);
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ status: 204 });

    await setAccessToken('token-b');
    await setActionOwner(2);
    track('CLICK', { target: 'by-b' });
    await flush();
    expect(sent().events.map((e: { target: string }) => e.target)).toEqual(['by-b']);
    expect(auth()).toBe('Bearer token-b');
    expect(mockDisk.get(1)).toHaveLength(1);
  });

  it('401: keeps the events until the app has refreshed the token', async () => {
    await setActionOwner(1);
    reply(401);
    track('CLICK');
    await flush();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(__queued()).toHaveLength(1);
    await setAccessToken('token-new');
    await flush();
    expect(auth(1)).toBe('Bearer token-new');
    expect(__queued()).toEqual([]);
  });

  it.each([404, 405])('%s (an older server): stops until the next start', async (status) => {
    await setActionOwner(1);
    reply(status);
    track('CLICK');
    await flush();
    track('CLICK');
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([429, 500, 0])('%s: backs off, longer each time', async (status) => {
    await setActionOwner(1);
    fetchMock.mockResolvedValue({ status });
    track('CLICK');
    await flush();
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    jest.setSystemTime(Date.now() + FLUSH_MS + 1);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    jest.setSystemTime(Date.now() + FLUSH_MS + 1);
    await flush();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(__queued()).toHaveLength(1);
  });

  it('drops a batch the server can never accept', async () => {
    await setActionOwner(1);
    reply(422);
    track('CLICK');
    await flush();
    expect(__queued()).toEqual([]);
  });

  it('sign-out: one attempt to send, then nothing is left', async () => {
    await setActionOwner(1);
    fetchMock.mockRejectedValue(new Error('offline'));
    track('CLICK');
    await endActionSession(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(mockDisk.get(1)).toEqual([]);
    expect(__queued()).toEqual([]);
  });

  it('a refused session keeps the backlog for the same person', async () => {
    await setActionOwner(1);
    track('CLICK');
    await clearTokens();
    await endActionSession(true);
    expect(mockDisk.get(1)).toHaveLength(1);
  });

  it('masks long digit runs and phone numbers', async () => {
    await setActionOwner(1);
    track('CLICK', { target: 'PINFL 12345678901234', place: 'Tel: +998 90 123 45 67, 24.12.2026' });
    expect(__queued()[0]).toMatchObject({ target: 'PINFL ***', place: 'Tel: ***, 24.12.2026' });
  });
});
