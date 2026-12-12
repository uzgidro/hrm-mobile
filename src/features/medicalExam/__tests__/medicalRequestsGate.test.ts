// Who sees the «Ko'rik so'rovlari» module: the clinic must be on, one of the two server flags must be true,
// and an older server (neither key sent) keeps it out of the menu.
import { CATALOG } from '@/utils/moduleCatalog';
import { canAccessPage } from '@/utils/roles';
import type { User } from '@/types';

const emp = (extra: Record<string, unknown>) => ({ id: 1, type: 'employee', employee: { id: 5 }, ...extra }) as unknown as User;

describe('medicalRequests gate', () => {
  it('is shown to a requester, to the desk, and to both', () => {
    expect(canAccessPage(emp({ medical_enabled: true, medical_can_request: true, medical_can_answer: false }), 'medicalRequests')).toBe(true);
    expect(canAccessPage(emp({ medical_enabled: true, medical_can_request: false, medical_can_answer: true }), 'medicalRequests')).toBe(true);
    expect(canAccessPage(emp({ medical_enabled: true, medical_can_request: true, medical_can_answer: true }), 'medicalRequests')).toBe(true);
  });

  it('is hidden when both flags are false, or the clinic is off', () => {
    expect(canAccessPage(emp({ medical_enabled: true, medical_can_request: false, medical_can_answer: false }), 'medicalRequests')).toBe(false);
    expect(canAccessPage(emp({ medical_enabled: false, medical_can_request: true, medical_can_answer: true }), 'medicalRequests')).toBe(false);
  });

  it('is hidden on an older server that sends neither flag', () => {
    expect(canAccessPage(emp({ medical_enabled: true }), 'medicalRequests')).toBe(false);
  });

  it('has a catalog entry that points at the route', () => {
    expect(CATALOG.find((e) => e.page === 'medicalRequests')?.route).toBe('/tibbiy-sorovlar');
  });
});
