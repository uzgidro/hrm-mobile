import type { User } from '@/types';
import {
  HOME_BLOCK_KEYS,
  builtinHome,
  moveBlock,
  reorderBlocks,
  normaliseHome,
  normaliseSetup,
  placeByDesign,
  standardSetup,
  visibleHome,
  type HomeBlockKey,
} from '../homeBlocks';
import { homePersona, quickActions, QUICK_MAX, type HomePersona } from '../homePersona';
import { homeBoardFor } from '@/utils/homeBoard';
import { readLocalCopy } from '../useHomeBoard';

const employee = { id: 1, type: 'employee', employee: { id: 7 } } as unknown as User;
const role = (r: string, extra: object = {}) =>
  ({ id: 2, type: 'employee', employee: { id: 8, is_multi_org_user: true, multi_org_employee_role: r }, ...extra }) as unknown as User;
const master = { id: 3, type: 'master-admin' } as unknown as User;

describe('normaliseHome', () => {
  it('keeps order, drops unknown and repeated keys', () => {
    expect(normaliseHome({ blocks: ['live', 'nope', 'tiles', 'live', 5, null] }, 'leader')).toEqual(['live', 'tiles']);
  });
  it('an empty list is a choice; a list of unknown keys is not a config', () => {
    expect(normaliseHome({ blocks: [] }, 'leader')).toEqual([]);
    expect(normaliseHome({ blocks: ['gone'] }, 'leader')).toBeNull();
  });
  it.each([null, undefined, 'x', 3, [], ['tiles'], {}, { blocks: 'tiles' }])('not a config: %p', (raw) => {
    expect(normaliseHome(raw, 'leader')).toBeNull();
  });
  it('an arrangement of the other board is ignored', () => {
    expect(normaliseHome({ board: 'employee', blocks: ['hero'] }, 'leader')).toBeNull();
    expect(normaliseHome({ board: 'leader', blocks: ['tiles'] }, 'leader')).toEqual(['tiles']);
  });
});

describe('standardSetup', () => {
  const standard = (defaults: unknown, r: string, persona: HomePersona) => standardSetup(defaults, 'leader', r, persona).blocks;
  it("the administrator's mobile:<role> wins over the designed one", () => {
    const defaults = { 'mobile:hr': { v: 2, blocks: ['birthdays', 'tiles'] }, 'hr:hr': { main: ['tasks'] } };
    expect(standard(defaults, 'hr', 'hr')).toEqual(['birthdays', 'tiles']);
    expect(standard(defaults, 'deputy', 'deputy')).toEqual(builtinHome('deputy'));
  });
  it.each([undefined, null, 'x', [], { 'mobile:hr': { main: [] } }, { 'mobile:hr': { blocks: ['gone'] } }])(
    'invalid → designed: %p',
    (defaults) => expect(standard(defaults, 'hr', 'hr')).toEqual(builtinHome('hr')),
  );
});

/** What the account opens the home screen with. */
const opens = (u: User) => {
  const board = homeBoardFor(u);
  if (board !== 'employee' && board !== 'leader') return board;
  return visibleHome(builtinHome(homePersona(u)), u, board);
};
const REST: HomeBlockKey[] = ['today', 'birthdays', 'news'];
const nurse = { ...employee, nurse_branch_ids: [1] } as unknown as User;
const registrar = { ...employee, sanatorium_home: true, sanatorium_roles: ['registrar'] } as unknown as User;
const doctor = { ...employee, is_doctor: true, medical_reception: false } as unknown as User;
const head = { ...employee, is_line_manager: true } as unknown as User;
const chairman = role('ministr', { chairman_tasks_allowed: true });

describe('what each role opens with', () => {
  it('employee: own day, what waits, shortcuts, own request', () =>
    expect(opens(employee)).toEqual(['trip', 'hero', 'desk', 'quick', 'request', 'week', 'birthdays', 'today', 'news']));
  it('nurse: the health check before anything else', () => {
    expect(homePersona(nurse)).toBe('duty');
    expect(opens(nurse)).toEqual(['trip', 'health', 'desk', 'myday', 'quick', 'request', ...REST]);
  });
  it('doctor: the patient in the room before anything else', () => {
    expect(homePersona(doctor)).toBe('duty');
    expect(opens(doctor).slice(0, 3)).toEqual(['trip', 'doctor', 'desk']);
  });
  it('department head: own day, then the requests to answer', () => {
    expect(homePersona(head)).toBe('head');
    expect(opens(head)).toEqual(['trip', 'hero', 'leaves', 'desk', 'quick', 'week', 'birthdays', 'today', 'news']);
  });
  it('sanatorium staff: the day of the sanatorium first', () => {
    expect(homePersona(registrar)).toBe('duty');
    expect(opens(registrar)).toEqual(['trip', 'sanatorium', 'desk', 'myday', 'quick', 'request', ...REST]);
  });
  it('an employee only linked to a sanatorium, without a role in it, is an employee', () =>
    expect(homePersona({ ...employee, sanatorium_home: true } as User)).toBe('employee'));
  it.each<[string, HomePersona, HomeBlockKey[]]>([
    ['hr', 'hr', ['trip', 'presence', 'desk', 'quick', 'late', 'composition', 'week', 'birthdays', 'news']],
    ['deputy', 'deputy', ['trip', 'signing', 'presence', 'leaves', 'today', 'birthdays', 'composition', 'discipline', 'news']],
    ['dashboard', 'viewer', ['trip', 'presence', 'desk', 'quick', 'late', 'live', 'myday', ...REST]],
    ['nazoratchi', 'viewer', ['trip', 'presence', 'desk', 'quick', 'live', 'myday', ...REST]],
    ['accounting', 'accounting', ['trip', 'presence', 'desk', 'quick', 'myday', ...REST]],
  ])('%s', (r, persona, want) => {
    expect(homePersona(role(r))).toBe(persona);
    expect(opens(role(r))).toEqual(want);
  });
  it('chairman: the next meeting first', () => {
    expect(homePersona(chairman)).toBe('chairman');
    expect(opens(chairman).slice(0, 4)).toEqual(['trip', 'agenda', 'pulse', 'leaves']);
  });
  it('master admin: the company and the system, nothing personal', () =>
    expect(opens(master)).toEqual(['presence', 'desk', 'system', 'quick', 'late', 'composition', 'discipline', 'birthdays', 'news']));
  it.each([['kpp', 'post'], ['guest', 'guest'], ['admin', 'admin']])('%s has no board of its own', (type, where) =>
    expect(opens({ id: 5, type } as unknown as User)).toBe(where));
  it('nobody is given the same block twice', () => {
    for (const p of ['employee', 'duty', 'head', 'chairman', 'deputy', 'viewer', 'accounting', 'hr', 'master'] as const) {
      expect(new Set(builtinHome(p)).size).toBe(builtinHome(p).length);
    }
  });
});

describe('shortcuts', () => {
  it.each([['employee', employee], ['nurse', nurse], ['registrar', registrar], ['hr', role('hr')], ['viewer', role('dashboard')], ['master', master]])(
    '%s: a few, all different',
    (_n, u) => {
      const keys = quickActions(u).map((a) => a.key);
      expect(keys.length).toBeGreaterThan(1);
      expect(keys.length).toBeLessThanOrEqual(QUICK_MAX);
      expect(new Set(keys).size).toBe(keys.length);
    },
  );
  it('only pages the account may open', () => {
    expect(quickActions(employee).map((a) => a.key)).not.toContain('employees');
    expect(quickActions(registrar)[0]!.key).toBe('sanRequests');
    expect(quickActions(master).map((a) => a.key)).toContain('users');
  });
});

describe('an arrangement saved before the new blocks', () => {
  const read = (raw: unknown, persona: HomePersona, board: 'employee' | 'leader' = 'leader') =>
    normaliseSetup(raw, board, persona)?.blocks.filter((k) => k !== 'doctor'); // drawn for a doctor only
  it('keeps its order and gets only what the role must act on', () => {
    expect(read({ blocks: ['week', 'hero', 'stats'] }, 'employee', 'employee')).toEqual(['week', 'hero', 'desk', 'stats']);
    expect(read({ blocks: ['tiles', 'leaves', 'live'] }, 'deputy')).toEqual(['tiles', 'signing', 'leaves', 'live']);
    expect(read({ blocks: ['tiles', 'leaves'] }, 'chairman')).toEqual(['tiles', 'agenda', 'leaves']);
  });
  it('the current version is taken as it is: a removed block does not come back', () =>
    expect(read({ v: 2, blocks: ['week', 'hero'] }, 'employee', 'employee')).toEqual(['week', 'hero']));
  it('an empty screen stays empty', () => expect(read({ blocks: [] }, 'employee', 'employee')).toEqual([]));
  it('blocks a newer app knows are skipped', () =>
    expect(read({ v: 9, blocks: ['hologram', 'week'] }, 'employee', 'employee')).toEqual(['week']));
  it('every block of the old boards is still known; the removed quiz block is dropped', () => {
    const old = ['sanatorium', 'health', 'trip', 'leaves', 'hero', 'timeline', 'stats', 'week', 'quiz', 'birthdays', 'tiles', 'live', 'status', 'composition', 'discipline'];
    expect(read({ v: 2, blocks: old }, 'hr')).toEqual(old.filter((k) => k !== 'quiz'));
  });
});

describe('placeByDesign', () => {
  it('after its nearest neighbour above, else before the first one below, else at the end', () => {
    expect(placeByDesign(['hero', 'week'], 'request', 'employee')).toEqual(['hero', 'request', 'week']);
    expect(placeByDesign(['news', 'timeline'], 'hero', 'employee')).toEqual(['hero', 'news', 'timeline']);
    expect(placeByDesign(['hero'], 'timeline', 'employee')).toEqual(['hero', 'timeline']);
    expect(placeByDesign(['hero'], 'hero', 'employee')).toEqual(['hero']);
  });
});

describe('a config never grants access', () => {
  it('an employee cannot put leader blocks on the board', () => {
    expect(visibleHome([...HOME_BLOCK_KEYS], employee, 'employee')).not.toEqual(
      expect.arrayContaining(['tiles']),
    );
    for (const k of ['tiles', 'live', 'status', 'composition', 'discipline', 'sanatorium', 'health', 'doctor', 'agenda', 'presence', 'pulse', 'late', 'system'] as const) {
      expect(visibleHome([k], employee, 'employee')).toEqual([]);
    }
  });
  it('my-day blocks on the leader board need an employee card', () => {
    expect(visibleHome(['hero', 'stats'], master, 'leader')).toEqual([]);
    expect(visibleHome(['hero', 'stats'], role('hr'), 'leader')).toEqual(['hero', 'stats']);
  });
});

describe('moveBlock', () => {
  it('moves past the visible neighbour; unseen blocks keep their places', () => {
    const all: HomeBlockKey[] = ['sanatorium', 'tiles', 'health', 'live'];
    expect(moveBlock(all, ['tiles', 'live'], 'live', -1)).toEqual(['sanatorium', 'live', 'health', 'tiles']);
  });
  it('the edges stay', () => {
    expect(moveBlock(['tiles', 'live'], ['tiles', 'live'], 'tiles', -1)).toEqual(['tiles', 'live']);
    expect(moveBlock(['tiles', 'live'], ['tiles', 'live'], 'live', 1)).toEqual(['tiles', 'live']);
  });
});

describe('reorderBlocks', () => {
  const seen: HomeBlockKey[] = ['tiles', 'live', 'status'];
  const all: HomeBlockKey[] = ['sanatorium', 'tiles', 'health', 'live', 'status'];
  it.each<[number, number, HomeBlockKey[]]>([
    [0, 2, ['sanatorium', 'live', 'health', 'status', 'tiles']],
    [2, 0, ['sanatorium', 'status', 'health', 'tiles', 'live']],
    [1, 2, ['sanatorium', 'tiles', 'health', 'status', 'live']],
  ])('%i → %i: unseen blocks keep their places', (from, to, want) => {
    expect(reorderBlocks(all, seen, from, to)).toEqual(want);
  });
  it.each([[1, 1], [-1, 0], [0, 3], [3, 0], [0.5, 1], [NaN, 0]])('%p → %p changes nothing', (from, to) => {
    expect(reorderBlocks(all, seen, from, to)).toEqual(all);
  });
  it('never mutates its input', () => {
    const copy = [...all];
    reorderBlocks(all, seen, 0, 2);
    expect(all).toEqual(copy);
  });
});

describe('readLocalCopy', () => {
  const copy = { v: 2, uid: 1, board: 'leader', custom: true, blocks: ['live'] };
  const read = (raw: unknown, uid: number | undefined, board: 'employee' | 'leader') => readLocalCopy(raw, uid, board, 'hr');
  it('own copy', () => expect(read(copy, 1, 'leader')).toEqual({ blocks: ['live'], custom: true }));
  it("another account's copy, another board, no account — ignored", () => {
    expect(read(copy, 2, 'leader')).toBeNull();
    expect(read(copy, 1, 'employee')).toBeNull();
    expect(read(copy, undefined, 'leader')).toBeNull();
    expect(read(null, 1, 'leader')).toBeNull();
  });
  it('an old copy of the standard would flash the old design — ignored; an own arrangement is not', () => {
    expect(read({ ...copy, v: undefined, custom: false }, 1, 'leader')).toBeNull();
    expect(read({ ...copy, v: undefined }, 1, 'leader')?.custom).toBe(true);
  });
});
