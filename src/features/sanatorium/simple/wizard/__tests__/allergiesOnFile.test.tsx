// Allergies on file are shown to the receptionist, sent back with `allergies_seen` and never lost silently.
import React, { useEffect, useState } from 'react';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { act, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { buildBody, derive, emptyState, newMember, type WizState } from '../state';
import { useAllergiesOnFile } from '../useAllergiesOnFile';

const mock = new MockAdapter(apiClient);
const T = '2026-12-11';
const ctx = { checkIn: true, childLimit: 14, diet: true, documents: true, packages: true };
const base = (): WizState => ({ ...emptyState(T), members: [newMember({ guest_id: 9, locked: true, full_name: 'Aliyev Vali', birth_date: '1980-01-01', phone: '+998901234567' })] });
const bodyOf = (s: WizState) => buildBody(s, derive(s, undefined, 14), ctx).members?.[0];

const probe: { s: WizState; set: (p: Partial<WizState>) => void } = { s: base(), set: () => undefined };
const live = () => probe.s;
const setLive = (p: Partial<WizState>) => probe.set(p);
function Probe() {
  const [s, setS] = useState<WizState>(base());
  useEffect(() => { probe.s = s; probe.set = (p) => setS((x) => ({ ...x, ...p })); });
  useAllergiesOnFile(s.members[0]!, s, (p) => setS((x) => ({ ...x, ...p })));
  return null;
}
const mountWith = async (file: string | null) => {
  mock.reset();
  mock.onGet(/medical-history/).reply(200, { guest_id: 9, full_name: 'Aliyev Vali', conditions: null, allergies: file, stays: [] });
  await renderWithProviders(<Probe />);
};

describe('allergies on file', () => {
  it('shown and edited: the field holds the file, the edit replaces it', async () => {
    await mountWith('asal');
    const k = live().members[0]!.key;
    await waitFor(() => expect(live().allergies[k]).toBe('asal'));
    expect(live().allergiesSeen[k]).toBe('asal');
    await act(async () => setLive({ allergies: { [k]: 'asal, yong‘oq' } }));
    expect(bodyOf(live())).toMatchObject({ allergies: 'asal, yong‘oq', allergies_seen: 'asal' });
  });
  it('shown and cleared: an empty text is sent with what was seen', async () => {
    await mountWith('asal');
    const k = live().members[0]!.key;
    await waitFor(() => expect(live().allergies[k]).toBe('asal'));
    await act(async () => setLive({ allergies: { [k]: '' } }));
    expect(bodyOf(live())).toMatchObject({ allergies: '', allergies_seen: 'asal' });
  });
  it('typed before the file loaded: kept, and not marked as seen so the server only adds', async () => {
    const k = base().members[0]!.key;
    mock.reset();
    mock.onGet(/medical-history/).reply(200, { guest_id: 9, full_name: 'x', conditions: null, allergies: 'asal', stays: [] });
    const seen: { s?: WizState } = {};
    function Typed() {
      const [s, setS] = useState<WizState>(() => { const b = base(); return { ...b, allergies: { [b.members[0]!.key]: 'sut' } }; });
      useEffect(() => { seen.s = s; });
      useAllergiesOnFile(s.members[0]!, s, (p) => setS((x) => ({ ...x, ...p })));
      return null;
    }
    await renderWithProviders(<Typed />);
    await new Promise((r) => setTimeout(r, 200));
    const s = seen.s!;
    const key = s.members[0]!.key;
    expect(s.allergies[key]).toBe('sut');
    expect(s.allergiesSeen[key]).toBeUndefined();
    const m = bodyOf(s);
    expect(m).toMatchObject({ allergies: 'sut' });
    expect(m).not.toHaveProperty('allergies_seen');
    expect(k).toBeTruthy();
  });
  it('nothing on file and nothing typed: nothing is sent', async () => {
    await mountWith(null);
    await new Promise((r) => setTimeout(r, 200));
    expect(bodyOf(live())).not.toHaveProperty('allergies');
  });
  it('the diet section off: allergies are not sent', () => {
    const b = base();
    const s = { ...b, allergies: { [b.members[0]!.key]: 'asal' }, allergiesSeen: { [b.members[0]!.key]: 'asal' } };
    expect(buildBody(s, derive(s, undefined, 14), { ...ctx, diet: false }).members?.[0]).not.toHaveProperty('allergies');
  });
});
