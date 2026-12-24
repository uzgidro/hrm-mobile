import React from 'react';
import fs from 'fs';
import path from 'path';
import { Pressable, View } from 'react-native';
import { renderWithProviders, screen, fireEvent } from '@/test/renderWithProviders';
import { Text, TextInput } from '@/ui/scaled';
import { FormInput } from '@/components/FormInput';
import { PasswordInput } from '@/ui/PasswordInput';
import { Sheet } from '@/ui/Sheet';
import { PinPad } from '@/features/security/components/PinPad';
import { __queued, __resetActionQueue, setActionOwner } from '../queue';
import { resolvePress, type Fiber } from '../resolve';
import { __resetPresses, pressEnd, pressMove, pressStart } from '../press';
import { listenToPointer } from '../ActionCapture';
import { __resetSearches, fileName, trackSearch } from '../events';
import { pageTitle } from '../pageTitles';
import { appHidden, appShown, closeScreen, screenChanged } from '../screen';

jest.mock('../store', () => ({ readEvents: jest.fn(async () => []), writeEvents: jest.fn() }));

const fiber = (el: unknown) => (el as { unstable_fiber: Fiber }).unstable_fiber;
const node = (testID: string) => fiber(screen.getByTestId(testID, { includeHiddenElements: true }));
const byText = (t: string) => fiber(screen.getByText(t));
const clicks = () => __queued().filter((e) => e.event === 'CLICK');

beforeEach(async () => {
  __resetActionQueue();
  __resetPresses();
  __resetSearches();
  global.fetch = jest.fn(async () => ({ status: 204 })) as never;
  await setActionOwner(1);
});
afterEach(() => __resetActionQueue());

describe('what was pressed, read from the rendered tree', () => {
  it('the label a screen reader says, else the texts inside, else the testID', async () => {
    await renderWithProviders(
      <View>
        <Pressable onPress={() => {}} accessibilityRole="button" accessibilityLabel="Yopish">
          <View testID="x" />
        </Pressable>
        <Pressable onPress={() => {}}>
          <View>
            <Text>Yangi yig‘ilish</Text>
          </View>
        </Pressable>
        <Pressable onPress={() => {}} testID="person-row-7">
          <View testID="inside" />
        </Pressable>
        <View testID="bare" />
      </View>,
    );
    expect(resolvePress(node('x'))).toMatchObject({ kind: 'button', target: 'Yopish' });
    expect(resolvePress(byText('Yangi yig‘ilish'))).toMatchObject({ kind: 'button', target: 'Yangi yig‘ilish' });
    expect(resolvePress(node('inside'))).toMatchObject({ kind: 'row', target: 'person-row-7' });
    expect(resolvePress(node('bare'))).toEqual({ kind: 'other', target: undefined, place: undefined });
  });

  it('names the open window as the place', async () => {
    await renderWithProviders(
      <Sheet visible onClose={() => {}} title="Yig‘ilish yaratish">
        <Pressable onPress={() => {}} accessibilityRole="button">
          <Text>Saqlash</Text>
        </Pressable>
      </Sheet>,
    );
    expect(resolvePress(byText('Saqlash'))).toMatchObject({ target: 'Saqlash', place: 'Oyna: Yig‘ilish yaratish' });
    expect(__queued()).toContainEqual(expect.objectContaining({ event: 'WINDOW_OPEN', target: 'Yig‘ilish yaratish' }));
  });

  it('never copies a secret shown on screen', async () => {
    await renderWithProviders(
      <Pressable onPress={() => {}}>
        <Text testID="issued-password">Qwerty-77</Text>
        <Text>Nusxa olish</Text>
      </Pressable>,
    );
    expect(resolvePress(byText('Nusxa olish')).target).toBe('Nusxa olish');
    expect(resolvePress(byText('Qwerty-77')).target).toBe('Nusxa olish');
  });
});

describe('presses', () => {
  const tree = () =>
    renderWithProviders(
      <Pressable onPress={() => {}} accessibilityRole="button">
        <Text>Saqlash</Text>
      </Pressable>,
    );

  it('a finger that stayed is a CLICK with coordinates', async () => {
    await tree();
    pressStart(1, 100, 200, byText('Saqlash'));
    pressEnd(1, 103, 202);
    expect(clicks()[0]).toMatchObject({ target: 'Saqlash', data: { kind: 'button', x: 100, y: 200 } });
    expect(clicks()[0]!.data!.vw).toBeGreaterThan(0);
  });

  it('a finger that moved was scrolling, even if it came back', async () => {
    await tree();
    pressStart(1, 100, 200, byText('Saqlash'));
    pressEnd(1, 100, 260);
    pressStart(2, 100, 200, byText('Saqlash'));
    pressMove(2, 100, 150);
    pressEnd(2, 100, 200);
    expect(clicks()).toEqual([]);
  });

  it('empty space is recorded as «other»', async () => {
    await renderWithProviders(<View testID="bg" />);
    pressStart(1, 5, 6, node('bg'));
    pressEnd(1, 5, 6);
    expect(clicks()[0]).toMatchObject({ data: { kind: 'other', x: 5, y: 6 } });
    expect(clicks()[0]!.target).toBeUndefined();
  });

  it('hears a browser mouse through pointer events', async () => {
    await tree();
    const listeners: Record<string, (e: unknown) => void> = {};
    listenToPointer({
      addEventListener: (n: string, fn: never) => void (listeners[n] = fn),
      removeEventListener: () => {},
    } as never);
    const target = { __reactFiber$abc: byText('Saqlash') };
    listeners.pointerdown!({ button: 0, pointerId: 1, clientX: 10, clientY: 10, target });
    listeners.pointerup!({ pointerId: 1, clientX: 10, clientY: 10 });
    expect(clicks()).toHaveLength(1);
  });

  it('the PIN pad is never logged key by key', async () => {
    await renderWithProviders(<PinPad value="" onChange={() => {}} title="PIN" />);
    for (const [i, d] of ['1', '5', '9', 'backspace'].entries()) {
      pressStart(i, 10 + i, 20, node(`pin-face-${d}`));
      pressEnd(i, 10 + i, 20);
    }
    expect(clicks()).toEqual([expect.objectContaining({ target: 'PIN kod ekrani', data: { kind: 'other' } })]);
    expect(JSON.stringify(__queued())).not.toMatch(/pin-key|"1"|"5"|"9"|"x"/);
  });
});

describe('typing', () => {
  const inputs = () => __queued().filter((e) => e.event === 'INPUT');

  it('the field name and the length, never the text', async () => {
    await renderWithProviders(<FormInput label="Mavzu" value="" onChangeText={() => {}} testID="f" />);
    const f = screen.getByTestId('f');
    await fireEvent(f, 'focus', { _targetInst: fiber(f) });
    await fireEvent.changeText(f, 'maxfiy matn');
    await fireEvent(f, 'blur');
    expect(inputs()).toEqual([expect.objectContaining({ target: 'Mavzu', data: { length: 11 } })]);
    expect(JSON.stringify(__queued())).not.toContain('maxfiy');
  });

  it('a password gives no length, shown or hidden', async () => {
    await renderWithProviders(<PasswordInput placeholder="Parol" value="" onChangeText={() => {}} testID="p" />);
    await fireEvent.press(screen.getByTestId('p-eye'));
    const f = screen.getByTestId('p');
    await fireEvent(f, 'focus', { _targetInst: fiber(f) });
    await fireEvent.changeText(f, 'sir-so-z');
    await fireEvent(f, 'blur');
    expect(inputs()).toEqual([expect.objectContaining({ target: 'Parol', data: {} })]);
  });

  it('passing through a field is not an input', async () => {
    await renderWithProviders(<TextInput placeholder="Izoh" testID="t" value="oldin yozilgan" />);
    await fireEvent(screen.getByTestId('t'), 'focus');
    await fireEvent(screen.getByTestId('t'), 'blur');
    expect(inputs()).toEqual([]);
  });
});

describe('search, files, screens', () => {
  const searches = () => __queued().filter((e) => e.event === 'SEARCH');

  it('one SEARCH per term and endpoint; the term still being typed is replaced', () => {
    trackSearch({ url: 'employees', params: { search: 'a' } });
    trackSearch({ url: 'employees', params: { search: 'al' } });
    trackSearch({ url: 'employees', params: { search: 'ali' } });
    trackSearch({ url: 'employees/stats', params: { search: 'ali' } });
    trackSearch({ url: 'employees', params: { search: 'ali', page: 2 } });
    trackSearch({ url: 'employees', params: { page: 2 } });
    expect(searches()).toEqual([expect.objectContaining({ target: 'ali', data: { query: 'ali', where: 'employees' } })]);
  });

  it('a file name never carries the signed query', () => {
    expect(fileName('https://s3.local/a/Buyruq%2012.pdf?X-Amz-Signature=abc')).toBe('Buyruq 12.pdf');
  });

  it('medical screens and the assistant: only the captions of the app itself name a press', () => {
    renderWithProviders(<View />);
    const node = (props: object, up: Fiber | null = null): Fiber => ({ return: up, child: null, sibling: null, memoizedProps: props });
    const press = (props: object, up: Fiber | null = null) => {
      pressStart(1, 5, 5, node({ onPress: () => {}, ...props }, up));
      pressEnd(1, 5, 5);
      const e = __queued().at(-1)!;
      return [e.target, e.place];
    };
    const sheet = node({ title: 'Bemor Karimova', onRequestClose: () => {} });
    for (const route of ['/medical-head-visit', '/sanatorium-guest', '/assistant']) {
      screenChanged(route, pageTitle(route));
      expect(press({ accessibilityLabel: 'Karimova Nodira' }, sheet)).toEqual([undefined, 'Oyna']);
      expect(press({ accessibilityLabel: 'Saqlash' })[0]).toBe('Saqlash');
      expect(press({ accessibilityLabel: 'Saqlash', accessibilityState: { selected: true } })[0]).toBeUndefined();
    }
    screenChanged('/zoom', pageTitle('/zoom'));
    expect(press({ accessibilityLabel: 'Karimova Nodira' }, sheet)).toEqual(['Karimova Nodira', 'Oyna: Bemor Karimova']);
    closeScreen();
  });

  it('PAGE_OPEN / PAGE_LEAVE count only the visible seconds', () => {
    jest.useFakeTimers();
    screenChanged('/zoom', pageTitle('/zoom'));
    jest.advanceTimersByTime(10_000);
    appHidden();
    jest.advanceTimersByTime(60_000);
    appShown();
    jest.advanceTimersByTime(5_000);
    screenChanged('/news', pageTitle('/news'));
    jest.useRealTimers();
    const pages = __queued().filter((e) => e.event.startsWith('PAGE'));
    expect(pages.map((e) => [e.event, e.page, e.data?.seconds])).toEqual([
      ['PAGE_OPEN', '/zoom', undefined],
      ['PAGE_LEAVE', '/zoom', 10],
      ['PAGE_LEAVE', '/zoom', 5],
      ['PAGE_OPEN', '/news', undefined],
    ]);
    expect(pages[0]!.title).toBe("Zoom yig'ilishlari");
  });

  it('every route of the app has a readable title', () => {
    const app = path.resolve(__dirname, '../../../../app');
    const routes: string[] = [];
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(dir)) {
        const p = path.join(dir, name);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (name.endsWith('.tsx') && name !== '_layout.tsx') {
          const route = p.slice(app.length).replace(/\/\([^)]+\)/g, '').replace(/\.tsx$/, '').replace(/\/index$/, '');
          routes.push(route || '/');
        }
      }
    };
    walk(app);
    expect(routes.filter((r) => pageTitle(r) === r || pageTitle(r).startsWith('modules.'))).toEqual([]);
  });
});
