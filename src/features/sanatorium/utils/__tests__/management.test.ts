import {
  attentionRoute, bookingIssues, ISSUE_KINDS, canSeeManagement, changeText, daysOf, nothingToCompare, knownAttention, managementIsHome, monthLabel, percentOf, splitRows, sumMoney, toMillions,
} from '../management';
import type { MgmtChange } from '../../api/management';

const u = (o: Record<string, unknown>) => o as never;

describe('management access', () => {
  it('needs the server flag; an older server never sends it', () => {
    expect(canSeeManagement(u({ sanatorium_roles: ['registrar'] }))).toBe(false);
    expect(canSeeManagement(u({ sanatorium_management: false }))).toBe(false);
    expect(canSeeManagement(null)).toBe(false);
    expect(canSeeManagement(u({ sanatorium_management: true }))).toBe(true);
  });
  it('is the home only for the view-only management', () => {
    expect(managementIsHome(u({ sanatorium_management: true, sanatorium_read_only: true }))).toBe(true);
    expect(managementIsHome(u({ sanatorium_management: true }))).toBe(false);
    expect(managementIsHome(u({ sanatorium_read_only: true }))).toBe(false);
  });
});

describe('bookingIssues', () => {
  it('debts are for the registrar (and the view-only account) only', () => {
    expect(bookingIssues(u({ sanatorium_roles: ['registrar'], sanatorium_read_only: true }))).toContain('left_in_debt');
    expect(bookingIssues(u({ sanatorium_roles: ['room_keeper'] }))).toEqual(['overstay', 'late_arrival', 'no_doctor']);
    expect(bookingIssues(u({ sanatorium_roles: ['kitchen'] }))).toEqual([]);
  });
});

describe('attention', () => {
  it('maps a kind to an existing screen, or none', () => {
    for (const kind of ISSUE_KINDS) expect(attentionRoute(kind)).toBe(`/sanatorium-bookings?issue=${kind}`);
    expect(attentionRoute('old_requests')).toBe('/sanatorium-requests');
    expect(attentionRoute('conclusions')).toBe('/sanatorium-conclusions');
    expect(attentionRoute('something_new')).toBeNull();
  });
  it('drops empty rows and kinds this version cannot name', () => {
    const rows = [{ kind: 'overstay', level: 'danger', count: 2 }, { kind: 'rooms_out', level: 'info', count: 0 }, { kind: 'alien', level: 'info', count: 4 }];
    expect(knownAttention(rows).map((r) => r.kind)).toEqual(['overstay']);
  });
});

describe('change text', () => {
  const ch = { occupancy_percent: -3.3, arrivals: 12.5, departures: 0, average_stay: null } as unknown as MgmtChange;
  it('shows an arrow and the sign, points for occupancy', () => {
    expect(changeText(ch, 'arrivals', 'pt')).toBe('▲ +12,5%');
    expect(changeText(ch, 'occupancy_percent', 'oldingi 30 kunda 18% edi')).toBe('▼ oldingi 30 kunda 18% edi');
    expect(changeText(ch, 'departures', 'pt')).toBe('= 0%');
  });
  it('is empty when there is nothing to compare', () => {
    expect(changeText(ch, 'average_stay', 'pt')).toBe('');
    expect(changeText(ch, 'revenue', 'pt')).toBe('');
    expect(nothingToCompare(ch)).toBe(false);
    expect(nothingToCompare(Object.fromEntries(Object.keys(ch).map((k) => [k, null])) as MgmtChange)).toBe(true);
    expect(daysOf({ from: '2026-10-19', to: '2026-11-17' })).toBe(30);
  });
});

describe('series helpers', () => {
  it('turns sums of money into millions and adds them up', () => {
    expect(toMillions([{ amount: '1500000.00' }, { collected: '250000' }])).toEqual([1.5, 0.3]);
    expect(sumMoney([{ amount: '100.50' }, { amount: '20' }])).toBeCloseTo(120.5);
  });
  it('labels months and splits counts in a fixed order, dropping zeros', () => {
    expect(monthLabel('2026-03')).toBe('03.26');
    expect(splitRows({ rest: 2, treatment: 5, other: 1, hotel: 0 }, ['treatment', 'hotel', 'rest'])).toEqual([
      { key: 'treatment', count: 5 }, { key: 'rest', count: 2 }, { key: 'other', count: 1 },
    ]);
    expect(splitRows(undefined, ['a'])).toEqual([]);
  });
  it('computes a safe percent', () => {
    expect(percentOf(1, 3)).toBe(33);
    expect(percentOf(1, 0)).toBe(0);
  });
});
