// Pure helpers of the guests audit package: reading the 409 answers (possible duplicate card, identity mismatch,
// duplicate organization) and building the body that is sent again once the registrar has decided.
export type DupCandidate = {
  id: number;
  full_name: string;
  birth_date: string | null;
  has_passport: boolean;
  last_stay: { planned_from: string; planned_to: string; status: string } | null;
};
/** `index` = position in the body's `members` array, null = the requester of an accept / the guest of `POST /guests`. */
export type DupInfo = { name: string; index: number | null; candidates: DupCandidate[] };
export type IdentityInfo = { name: string; guestId: number | null; index: number | null; canConfirm: boolean };
export type OrgDupInfo = { name: string; id: number | null; active?: boolean; by: 'tin' | 'name' };

type Params = Record<string, unknown>;
const idx = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);

export function parseDuplicate(params: Params): DupInfo {
  const list = Array.isArray(params.candidates) ? (params.candidates as Params[]) : [];
  return {
    name: typeof params.name === 'string' ? params.name : '',
    index: idx(params.index),
    candidates: list
      .filter((c) => typeof c?.id === 'number')
      .map((c) => ({
        id: c.id as number,
        full_name: String(c.full_name ?? ''),
        birth_date: typeof c.birth_date === 'string' ? c.birth_date : null,
        has_passport: c.has_passport === true,
        last_stay: c.last_stay && typeof c.last_stay === 'object' ? (c.last_stay as DupCandidate['last_stay']) : null,
      })),
  };
}

export const parseIdentity = (params: Params): IdentityInfo => ({
  name: typeof params.name === 'string' ? params.name : '',
  guestId: typeof params.guest_id === 'number' ? params.guest_id : null,
  index: idx(params.index),
  canConfirm: params.can_confirm === true,
});

export function parseOrgDuplicate(params: Params): OrgDupInfo {
  const o = (params.organization ?? {}) as Params;
  return { name: typeof o.name === 'string' ? o.name : '', id: typeof o.id === 'number' ? o.id : null, active: o.is_active !== false, by: params.by === 'tin' ? 'tin' : 'name' };
}

export type Resolution = { type: 'pick'; id: number } | { type: 'new' } | { type: 'confirm' };
const FIELDS = { guest_id: 'guest_id', force_new: 'force_new', confirm_identity: 'confirm_identity' } as const;
const patchOf = (r: Resolution): Record<string, unknown> =>
  r.type === 'pick' ? { [FIELDS.guest_id]: r.id } : r.type === 'new' ? { [FIELDS.force_new]: true } : { [FIELDS.confirm_identity]: true };

/**
 * The same body with the registrar's decision: member `index` (arrival / accept party) or, for `null`, the body itself
 * (the accept's requester, `POST /guests`). The input is never changed.
 */
export function resendBody<B extends object>(body: B, index: number | null, r: Resolution): B {
  if (index == null) return { ...body, ...patchOf(r) };
  const list = (body as { members?: Record<string, unknown>[] }).members ?? [];
  const members = list.map((m, i) => (i === index ? { ...m, ...patchOf(r) } : m));
  return { ...body, members };
}

/** Same body once more with the organization duplicate warning accepted. */
export const withForce = <B extends object>(body: B): B & { force: true } => ({ ...body, force: true });

/** Which card is merged into which: «this card stays» = the picked card goes into this one. */
export function mergePlan(thisId: number, pickedId: number, keep: 'this' | 'picked'): { fromId: number; intoId: number } {
  return keep === 'this' ? { fromId: pickedId, intoId: thisId } : { fromId: thisId, intoId: pickedId };
}
