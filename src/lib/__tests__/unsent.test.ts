// The native branch against an in-memory file system: what is on the disk after a restart and a sign-out.
import { useAuthStore } from '@/store/authStore';
import { audioFile, countUnsent, forgetUnsent, isTemporary, keepAudio, listUnsent, putUnsent, removeUnsent } from '../unsent';

const mockDisk = new Map<string, string>();
jest.mock('expo-file-system', () => {
  const uriOf = (parts: (string | { uri: string })[]) => parts.map((x) => (typeof x === 'string' ? x : x.uri)).join('/');
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) { this.uri = uriOf(parts); }
    get name() { return this.uri.split('/').pop()!; }
    get exists() { return mockDisk.has(this.uri); }
    text = async () => mockDisk.get(this.uri)!;
    write(v: string) { mockDisk.set(this.uri, v); }
    delete() { mockDisk.delete(this.uri); }
    async move(to: File) { mockDisk.set(to.uri, mockDisk.get(this.uri)!); mockDisk.delete(this.uri); this.uri = to.uri; }
  }
  class Directory {
    uri: string;
    exists = true;
    constructor(...parts: (string | { uri: string })[]) { this.uri = uriOf(parts); }
    create() { /* always there */ }
    list() { return [...mockDisk.keys()].filter((k) => k.startsWith(`${this.uri}/`) && !k.slice(this.uri.length + 1).includes('/')).map((k) => new File(k)); }
  }
  return { File, Directory, Paths: { document: { uri: 'file:///doc' } } };
});

const DIR = 'file:///doc/form-drafts/u1';
const signIn = (id: number) => useAuthStore.setState({ user: { id } as never, isAuthenticated: true } as never);
const restart = () => forgetUnsent();
const names = () => [...mockDisk.keys()].map((k) => k.split('/').pop()).sort();
const speak = async (id: string) => {
  mockDisk.set('file:///cache/r.m4a', 'sound');
  const audio = await keepAudio(id, { uri: 'file:///cache/r.m4a', name: 'speech.m4a', mimeType: 'audio/mp4' });
  await putUnsent({ id, kind: 'clip', key: 'medical|1|a', audio });
};

beforeEach(() => {
  mockDisk.clear();
  signIn(1);
  restart();
});

it('a recording leaves the cache folder, survives a restart and is deleted with its entry', async () => {
  await speak('r1');
  expect(names()).toEqual(['clip-r1.m4a', 'unsent.json']);
  restart();
  const [clip] = await listUnsent('clip', 'medical|1');
  expect((await audioFile(clip!.audio!)).uri).toBe(`${DIR}/clip-r1.m4a`);
  await removeUnsent('r1');
  expect(names()).toEqual([]);
});

it('two fields writing at once both stay', async () => {
  await Promise.all([putUnsent({ id: 'a', kind: 'draft', key: 'a' }), putUnsent({ id: 'b', kind: 'draft', key: 'b' })]);
  restart();
  expect(await countUnsent()).toBe(2);
});

it('anything older than three days is removed, with its sound', async () => {
  await speak('old');
  const later = Date.now() + 3 * 24 * 3600_000 + 1000;
  restart();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(later);
  expect(await countUnsent()).toBe(0);
  expect(names()).not.toContain('clip-old.m4a');
  clock.mockRestore();
});

it('signing out removes everything', async () => {
  await speak('r1');
  await useAuthStore.getState().logout();
  expect(names()).toEqual([]);
  signIn(1);
  expect(await countUnsent()).toBe(0);
});

it('a refused session keeps speech and text for the same person only, not the patient list', async () => {
  await speak('r1');
  await putUnsent({ id: 'd', kind: 'draft', key: 'd', value: 'matn' });
  await putUnsent({ id: 'c', kind: 'cache', key: 'c', value: ['bemor'] });
  await useAuthStore.getState().logout({ keepUnsent: true });
  expect(names()).toEqual(['clip-r1.m4a', 'unsent.json']);
  signIn(2);
  expect(await countUnsent()).toBe(0);
  signIn(1);
  expect(await countUnsent()).toBe(2);
  expect(await listUnsent('cache', '')).toHaveLength(0);
});

it('tells a lost connection from a refusal', () => {
  expect(isTemporary({ code: 'ERR_NETWORK' })).toBe(true);
  expect(isTemporary({ response: { status: 503 } })).toBe(true);
  expect(isTemporary({ response: { status: 409 } })).toBe(false);
  expect(isTemporary({ code: 'ERR_CANCELED' })).toBe(false);
});
