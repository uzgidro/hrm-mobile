import { foldLookalikes, isDocumentValid, maskPassportInput, normalizeDocument, validateGuestFields } from '../guests';
import { mergePlan, parseDuplicate, parseIdentity, parseOrgDuplicate, resendBody, withForce } from '../guestsAudit';

describe('document number', () => {
  it('folds Cyrillic look-alikes (any case) to Latin upper case', () => {
    expect(foldLookalikes('АВЕКМНОРСТХ')).toBe('ABEKMHOPCTX');
    expect(normalizeDocument('аа 1234567')).toBe('AA1234567');
    expect(normalizeDocument('Ка-12')).toBe('KA12');
  });
  it('masks Uzbek types to 2 letters + 7 digits, also from Cyrillic', () => {
    expect(maskPassportInput('аа1234567', 'passport_uz')).toBe('AA1234567');
    expect(maskPassportInput('ка 12345678', 'id_card')).toBe('KA1234567');
  });
  it('masks a foreign document to 20 letters / digits without the AA1234567 shape', () => {
    expect(maskPassportInput('x1-2y3z4', 'foreign')).toBe('X12Y3Z4');
    expect(maskPassportInput('a'.repeat(30), 'foreign')).toHaveLength(20);
  });
  it('validates by type', () => {
    expect(isDocumentValid('АА1234567', 'passport_uz')).toBe(true);
    expect(isDocumentValid('AA123456', 'id_card')).toBe(false);
    expect(isDocumentValid('X123', 'foreign')).toBe(false);
    expect(isDocumentValid('X12345', 'foreign')).toBe(true);
    expect(isDocumentValid('AB1234567', 'foreign')).toBe(true);
    expect(isDocumentValid('A'.repeat(21), 'foreign')).toBe(false);
  });
  it('validateGuestFields follows the document type', () => {
    expect(validateGuestFields({ name: 'Ali Valiyev', passport: 'P12345', phone: '', docType: 'foreign' }, 'guest').passport).toBeUndefined();
    expect(validateGuestFields({ name: 'Ali Valiyev', passport: 'P12345', phone: '' }, 'guest').passport).toBe('sanGuests.passportBad');
    expect(validateGuestFields({ name: 'Ali Valiyev', passport: 'аа1234567', phone: '' }, 'guest').passport).toBeUndefined();
  });
});

describe('409 answers', () => {
  it('reads a possible duplicate', () => {
    const d = parseDuplicate({ name: 'Ali', index: 1, candidates: [{ id: 5, full_name: 'Ali V', birth_date: '1990-01-02', has_passport: false, last_stay: { planned_from: '2026-01-01', planned_to: '2026-01-10', status: 'checked_out' } }, { bad: 1 }] });
    expect(d.index).toBe(1);
    expect(d.candidates).toHaveLength(1);
    expect(d.candidates[0]!.last_stay?.planned_to).toBe('2026-01-10');
    expect(parseDuplicate({}).index).toBeNull();
  });
  it('reads identity mismatch and organization duplicate', () => {
    expect(parseIdentity({ name: 'X', guest_id: 3, index: null, can_confirm: true })).toEqual({ name: 'X', guestId: 3, index: null, canConfirm: true });
    expect(parseIdentity({}).canConfirm).toBe(false);
    expect(parseOrgDuplicate({ organization: { id: 4, name: 'Uzgidro' }, by: 'tin' })).toEqual({ name: 'Uzgidro', id: 4, active: true, by: 'tin' });
    expect(parseOrgDuplicate({ organization: { id: 4, name: 'Uzgidro', is_active: false } }).active).toBe(false);
  });
});

describe('resendBody', () => {
  const body = { request_id: 1, members: [{ full_name: 'A' } as Record<string, unknown>, { full_name: 'B' }] };
  it('sets the decision on member i without touching the input', () => {
    const r = resendBody(body, 1, { type: 'pick', id: 9 });
    expect(r.members[1]).toEqual({ full_name: 'B', guest_id: 9 });
    expect(r.members[0]).toEqual({ full_name: 'A' });
    expect(body.members[1]).toEqual({ full_name: 'B' });
    expect(resendBody(body, 0, { type: 'new' }).members[0]).toEqual({ full_name: 'A', force_new: true });
    expect(resendBody(body, 0, { type: 'confirm' }).members[0]).toEqual({ full_name: 'A', confirm_identity: true });
  });
  it('sets the decision on the body itself for index null', () => {
    expect(resendBody({ a: 1 }, null, { type: 'pick', id: 2 })).toEqual({ a: 1, guest_id: 2 });
    expect(resendBody({ a: 1 }, null, { type: 'new' })).toEqual({ a: 1, force_new: true });
    expect(resendBody({ a: 1 }, null, { type: 'confirm' })).toEqual({ a: 1, confirm_identity: true });
  });
  it('withForce adds force', () => {
    expect(withForce({ name: 'Z' })).toEqual({ name: 'Z', force: true });
  });
});

describe('mergePlan', () => {
  it('this card stays by default: the picked card is merged into it', () => {
    expect(mergePlan(1, 2, 'this')).toEqual({ fromId: 2, intoId: 1 });
  });
  it('picked card stays: this card is merged into it', () => {
    expect(mergePlan(1, 2, 'picked')).toEqual({ fromId: 1, intoId: 2 });
  });
});
