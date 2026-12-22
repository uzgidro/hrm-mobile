import { canEditLetterDocument, canEditReportDocument } from '../letterPermissions';
import type { Letter, User } from '@/types';

const user = { type: 'employee' } as unknown as User;
const admin = { type: 'master-admin' } as unknown as User;
const doc = (over: Partial<Letter> = {}) => ({
  id: 1, letter_type: 'explanatory', status: 'draft', creator_employee_id: 7,
  generated_document_path: 'letters/1.docx', ...over,
}) as Letter;

describe('canEditLetterDocument', () => {
  it('lets the author, the submitter and a master-admin edit', () => {
    expect(canEditLetterDocument(doc(), user, 7)).toBe(true);
    expect(canEditLetterDocument(doc({ submitter_id: 9 }), user, 9)).toBe(true);
    expect(canEditLetterDocument(doc(), admin, undefined)).toBe(true);
    expect(canEditLetterDocument(doc(), user, 8)).toBe(false);
  });

  it('is off once the document is locked, even for a master-admin', () => {
    for (const over of [
      { is_stamped: true }, { status: 'registered' }, { status: 'rejected' }, { status: 'cancelled' },
      { generated_document_path: 'x.pdf' }, { generated_document_path: null },
      { letter_type: 'business_trip', signers: [{ employee_id: 3 }] },
    ] as Partial<Letter>[]) {
      expect(canEditLetterDocument(doc(over), admin, 7)).toBe(false);
    }
  });
});

describe('canEditReportDocument', () => {
  it('only while the report is not stamped yet', () => {
    expect(canEditReportDocument(doc({ status: 'report_submitted' }), user, 7)).toBe(true);
    expect(canEditReportDocument(doc({ status: 'report_approved' }), user, 7)).toBe(false);
    expect(canEditReportDocument(doc({ status: 'report_submitted', report_filename: 'a.pdf' }), user, 7)).toBe(false);
    expect(canEditReportDocument(doc({ status: 'report_submitted' }), user, 8)).toBe(false);
  });
});
