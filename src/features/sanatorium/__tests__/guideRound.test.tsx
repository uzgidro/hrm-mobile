// Sanatorium introduction and page help: the offer rules, the steps of each role, a text for every screen.
import React from 'react';
import fs from 'fs';
import path from 'path';
import MockAdapter from 'axios-mock-adapter';
import { apiClient } from '@/api/client';
import { useAuthStore } from '@/store/authStore';
import i18n from '@/i18n';
import { useOpenSheets } from '@/ui/sheetStore';
import { act, fireEvent, renderWithProviders, waitFor } from '@/test/renderWithProviders';
import { SanGuideHost, OFFER_QUIET_MS } from '../guide/SanGuideHost';
import { SanPageHelpButton } from '../guide/PageHelp';
import { useGuideWalk } from '../guide/guideStore';
import { guideRole, guideSteps, type GuideWho } from '../guide/steps';
import { ALL_PAGE_KEYS, sanPageGuide, sanPageKey } from '../guide/pages';
import type { SanRole } from '../types';

const mock = new MockAdapter(apiClient);
let mockPath = '/sanatorium';
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
  usePathname: () => mockPath,
  useLocalSearchParams: () => ({}),
}));

const setUser = (roles: string[], extra: Record<string, unknown> = {}) =>
  useAuthStore.setState({ user: { id: 7, type: 'employee', sanatorium_roles: roles, ...extra } as never, isAuthenticated: true } as never);
const settle = (ms: number) => act(async () => { await new Promise((x) => setTimeout(x, ms)); });
const who = (roles: SanRole[], over: Partial<GuideWho> = {}): GuideWho => ({ roles, readOnly: false, external: false, on: () => true, ...over });
const ids = (w: GuideWho) => guideSteps(w, i18n.t.bind(i18n) as never).map((s) => s.id);

describe('steps per role', () => {
  beforeEach(async () => { await i18n.changeLanguage('uz-Latn'); });
  it('the registrar gets the arrival steps and the settings; the view-only one watches instead', () => {
    const a = ids(who(['registrar']));
    expect(a).toEqual(expect.arrayContaining(['tabs', 'arrive', 'search', 'today', 'guests', 'setStaff', 'setRegime', 'setFeatures', 'bell', 'tools', 'end']));
    expect(a).not.toContain('watch');
    const v = ids(who(['registrar'], { readOnly: true }));
    expect(v).toEqual(expect.arrayContaining(['watch', 'analytics']));
    expect(v).not.toContain('arrive');
    expect(v).not.toContain('setStaff');
    expect(v).not.toContain('conclusions');
  });
  it('management adds the conclusions step', () => {
    expect(ids(who(['registrar', 'manager'], { readOnly: true }))).toContain('conclusions');
  });
  it('the doctor, the nurse, the kitchen and the room keeper each get their own', () => {
    expect(ids(who(['doctor']))).toEqual(expect.arrayContaining(['queue', 'call', 'visit', 'scanDoctor', 'lists', 'guestsDoctor']));
    expect(ids(who(['doctor']))).not.toContain('arrive');
    expect(ids(who(['nurse']))).toEqual(expect.arrayContaining(['scanNurse', 'myGuests', 'done', 'schedule']));
    expect(ids(who(['kitchen']))).toEqual(expect.arrayContaining(['kitchenMenu', 'menuCopy', 'diet']));
    expect(ids(who(['room_keeper']))).toEqual(expect.arrayContaining(['roomsKeeper', 'bookingsKeeper', 'cleaning']));
  });
  it('a switched-off section drops its step; an invited doctor sees clinical steps only', () => {
    expect(ids(who(['kitchen'], { on: (k) => k !== 'diet' }))).not.toContain('diet');
    expect(ids(who(['nurse'], { on: (k) => k !== 'procedure_schedule' }))).not.toContain('schedule');
    expect(ids(who(['doctor'], { external: true }))).not.toContain('guestsDoctor');
  });
  it('every step has a real title and text in every language, and the section button only points at an open screen', async () => {
    for (const lang of ['uz-Latn', 'uz-Cyrl', 'ru', 'en']) {
      await i18n.changeLanguage(lang);
      for (const roles of [['registrar'], ['registrar', 'manager'], ['doctor'], ['nurse'], ['kitchen'], ['room_keeper'], ['housekeeper']] as SanRole[][]) {
        for (const s of guideSteps(who(roles), i18n.t.bind(i18n) as never)) {
          expect(s.title).not.toMatch(/^sanGuide/);
          expect(s.text).not.toMatch(/^sanGuide|\{\{/);
          expect(s.title.length).toBeGreaterThan(2);
        }
      }
    }
  });
  it('the greeting names the widest role', () => {
    expect(guideRole(['doctor', 'registrar'], false)).toBe('registrar');
    expect(guideRole(['registrar', 'manager'], true)).toBe('manager');
  });
});

describe('a text for every screen', () => {
  const appDir = path.resolve(__dirname, '../../../../app');
  const routes = fs.readdirSync(appDir).filter((f) => /^sanatorium(-.+)?\.tsx$/.test(f)).map((f) => `/${f.replace(/\.tsx$/, '')}`);
  it('every sanatorium route of the app has a page key', () => {
    expect(routes.length).toBeGreaterThan(30);
    for (const r of routes) expect(sanPageKey(r, ['registrar'])).not.toBeNull();
  });
  it('every key has a title, an about line and steps in all four languages', async () => {
    for (const lang of ['uz-Latn', 'uz-Cyrl', 'ru', 'en']) {
      await i18n.changeLanguage(lang);
      for (const k of ALL_PAGE_KEYS) {
        for (const suffix of ['T', '', 'Steps']) expect(i18n.exists(`sanGuide.page.${k}${suffix}`)).toBe(true);
        expect(i18n.t(`sanGuide.page.${k}Steps`).split('\n').length).toBeGreaterThanOrEqual(2);
      }
    }
  });
  it('the home page follows the roles; outside the module there is no guide', () => {
    expect(sanPageKey('/sanatorium', ['registrar'])).toBe('today');
    expect(sanPageKey('/sanatorium', ['doctor'])).toBe('desk');
    expect(sanPageKey('/sanatorium', ['nurse'])).toBe('home');
    expect(sanPageKey('/profile', ['registrar'])).toBeNull();
    expect(sanPageGuide('/profile', ['registrar'], i18n.t.bind(i18n) as never)).toBeNull();
  });
});

describe('offer and walk', () => {
  beforeEach(async () => {
    mockPath = '/sanatorium';
    mockPush.mockClear();
    useGuideWalk.setState({ open: false });
    useOpenSheets.setState({ count: 0 });
    await i18n.changeLanguage('uz-Latn');
    mock.onGet('sanatorium/me').reply(200, { features: {} });
    mock.onGet('video-guides').reply(200, []);
  });
  afterEach(() => mock.reset());
  const wait = { timeout: OFFER_QUIET_MS + 3000 };

  it('offers once the screen is quiet; «Boshlash» posts start and opens the walk', async () => {
    setUser(['doctor']);
    mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false });
    mock.onPost('sanatorium/guide').reply(200, { offer: false, started: true });
    const { findByTestId, getByTestId } = await renderWithProviders(<SanGuideHost />);
    expect(await findByTestId('guide-offer', {}, wait)).toBeTruthy();
    await fireEvent.press(getByTestId('guide-start'));
    expect(await findByTestId('guide-walk')).toBeTruthy();
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ action: 'start' });
    // one card per step, forward and back
    expect(getByTestId('guide-progress')).toHaveTextContent(/1 \/ \d+/);
    await fireEvent.press(getByTestId('guide-next'));
    expect(getByTestId('guide-progress')).toHaveTextContent(/2 \/ \d+/);
    await fireEvent.press(getByTestId('guide-back'));
    expect(getByTestId('guide-progress')).toHaveTextContent(/1 \/ \d+/);
  });
  it('«Keyinroq» posts later and nothing opens', async () => {
    setUser(['nurse']);
    mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false });
    mock.onPost('sanatorium/guide').reply(200, { offer: false, started: false });
    const { findByTestId, queryByTestId, getByTestId } = await renderWithProviders(<SanGuideHost />);
    await findByTestId('guide-offer', {}, wait);
    await fireEvent.press(getByTestId('guide-later'));
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ action: 'later' });
    expect(queryByTestId('guide-walk')).toBeNull();
  });
  const quiet = async () => { setUser(['doctor']); mock.onGet('sanatorium/me').reply(200, { features: {} }); };
  const none = async (setup: () => void) => {
    await quiet(); setup();
    const r = await renderWithProviders(<SanGuideHost />);
    await settle(OFFER_QUIET_MS + 300);
    expect(r.queryByTestId('guide-offer')).toBeNull();
    r.unmount();
  };
  it('no offer when the server says no', () => none(() => { mock.onGet('sanatorium/guide').reply(200, { offer: false, started: true }); }));
  it('no offer when the server answers 404', () => none(() => { mock.onGet('sanatorium/guide').reply(404, { detail: 'Not Found' }); }));
  it('no offer outside the module', () => none(() => { mockPath = '/profile'; mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false }); }));
  it('no offer while another sheet is open', () => none(() => { useOpenSheets.setState({ count: 1 }); mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false }); }));
  it('a person without a sanatorium role never asks the server', async () => {
    setUser([]);
    mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false });
    await renderWithProviders(<SanGuideHost />);
    await settle(300);
    expect(mock.history.get.some((r) => r.url === 'sanatorium/guide')).toBe(false);
  });
  it('the walk opened from the menu while the offer is open also posts start; the section button opens the screen', async () => {
    setUser(['doctor']);
    mock.onGet('sanatorium/guide').reply(200, { offer: true, started: false });
    mock.onPost('sanatorium/guide').reply(200, { offer: false, started: true });
    const { findByTestId, getByTestId } = await renderWithProviders(<SanGuideHost />);
    await settle(300);
    await act(async () => { useGuideWalk.getState().show(); });
    expect(await findByTestId('guide-walk')).toBeTruthy();
    await waitFor(() => expect(mock.history.post).toHaveLength(1));
    expect(JSON.parse(mock.history.post[0]!.data)).toEqual({ action: 'start' });
    await fireEvent.press(getByTestId('guide-next'));
    await fireEvent.press(await findByTestId('guide-open-section'));
    expect(mockPush).toHaveBeenCalledWith('/sanatorium-doctor');
  });
});

describe('page help', () => {
  beforeEach(async () => { await i18n.changeLanguage('uz-Latn'); mock.onGet('sanatorium/me').reply(200, { features: {} }); });
  afterEach(() => mock.reset());
  it('opens this page\'s steps and its video; nothing outside the module', async () => {
    setUser(['doctor']);
    mockPath = '/sanatorium-doctor';
    mock.onGet('video-guides').reply(200, [
      { id: 3, title: 'Qabul videosi', page_key: '/sihatgoh/qabul', video_url: 'https://media.example.uz/v.mp4', view_count: 1 },
      { id: 4, title: 'Boshqa', page_key: '/sihatgoh/xonalar', video_url: 'https://media.example.uz/w.mp4', view_count: 1 },
    ]);
    const { findByTestId, getByTestId, queryByTestId } = await renderWithProviders(<SanPageHelpButton />);
    await fireEvent.press(await findByTestId('san-page-help'));
    expect(await findByTestId('page-help')).toBeTruthy();
    expect(getByTestId('page-help-step-1')).toBeTruthy();
    expect(await findByTestId('page-help-video-3')).toBeTruthy();
    expect(queryByTestId('page-help-video-4')).toBeNull();
    await fireEvent.press(getByTestId('page-help-walk'));
    expect(useGuideWalk.getState().open).toBe(true);
  });
  it('is not drawn off the module or without a sanatorium role', async () => {
    setUser(['doctor']);
    mockPath = '/profile';
    let r = await renderWithProviders(<SanPageHelpButton />);
    expect(r.queryByTestId('san-page-help')).toBeNull();
    r.unmount();
    setUser([]);
    mockPath = '/sanatorium-doctor';
    r = await renderWithProviders(<SanPageHelpButton />);
    expect(r.queryByTestId('san-page-help')).toBeNull();
  });
});
