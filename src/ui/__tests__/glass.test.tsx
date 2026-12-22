import React from 'react';
import { StyleSheet, Text as RNText } from 'react-native';
import { fireEvent, renderWithProviders, screen } from '@/test/renderWithProviders';
import { GroupedList, HeroCard, ListRow, PasswordInput, PeopleRow, QuickActions, Screen, StatTile } from '@/ui';
import { numberSize } from '../StatTile';

describe('HeroCard', () => {
  it('number, progress, figures and actions; the card itself is then not a button', async () => {
    const open = jest.fn();
    const go = jest.fn();
    await renderWithProviders(
      <HeroCard
        testID="hero"
        label="Bugun ishda"
        value={1204}
        unit="kishi"
        sub="1 380 dan"
        ring={{ value: 0.87, text: '87%' }}
        cols={[{ value: 31, label: 'kech' }, { value: 9, label: 'safar' }]}
        onPress={open}
        actions={[{ label: 'Ochish', onPress: go, testID: 'go' }]}
      />,
    );
    for (const s of ['Bugun ishda', '1204', 'kishi', '87%', '31', 'safar']) expect(screen.getByText(s)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('go'));
    expect(go).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    expect(screen.getByTestId('hero').props.accessibilityRole).not.toBe('button');
  });

  it('without actions the whole card opens', async () => {
    const open = jest.fn();
    await renderWithProviders(<HeroCard testID="hero" title="Ishdasiz" onPress={open} />);
    await fireEvent.press(screen.getByTestId('hero'));
    expect(open).toHaveBeenCalled();
  });
});

describe('StatTile', () => {
  it('ring shows the percentage, unit stands by the number', async () => {
    await renderWithProviders(<StatTile label="Kelganlar" value={87} unit="ta" ring={0.873} bars={[1, 4, 2]} onPress={() => {}} />);
    expect(screen.getByText('87%')).toBeTruthy();
    expect(screen.getByLabelText('Kelganlar: 87 ta')).toBeTruthy();
  });
  it('a long number gets smaller, never under the smallest size', () => {
    expect(numberSize('87', 140)).toBe(34);
    expect(numberSize('12 345 678', 110)).toBeLessThan(26);
    expect(numberSize('123 456 789 012 345', 60)).toBe(17);
  });
});

describe('QuickActions', () => {
  it('press, and the count is read with the name', async () => {
    const go = jest.fn();
    await renderWithProviders(<QuickActions items={[{ icon: 'check', label: 'Tasdiqlash', onPress: go, badge: 4 }]} />);
    await fireEvent.press(screen.getByLabelText('Tasdiqlash, 4'));
    expect(go).toHaveBeenCalled();
  });
});

describe('PeopleRow', () => {
  it('short name is shown, the full one is read', async () => {
    await renderWithProviders(
      <PeopleRow people={[{ id: 1, name: 'Karimov Anvar', short: 'Anvar', sub: 'Ta’til', tag: { label: '3 kun', tone: 'warning' }, onPress: () => {} }]} />,
    );
    expect(screen.getByText('Anvar')).toBeTruthy();
    expect(screen.getByLabelText('Karimov Anvar, Ta’til, 3 kun')).toBeTruthy();
  });
});

describe('GroupedList', () => {
  it('title link, rows, and the empty line only without rows', async () => {
    const more = jest.fn();
    const { rerender } = await renderWithProviders(
      <GroupedList title="Xatlar" more={{ label: 'Hammasi', onPress: more }} empty="Yangi xat yo‘q">
        <ListRow title="Birinchi" onPress={() => {}} />
        {false}
      </GroupedList>,
    );
    await fireEvent.press(screen.getByLabelText('Xatlar: Hammasi'));
    expect(more).toHaveBeenCalled();
    expect(screen.queryByText('Yangi xat yo‘q')).toBeNull();
    await rerender(<GroupedList title="Xatlar" empty="Yangi xat yo‘q">{[]}</GroupedList>);
    expect(screen.getByText('Yangi xat yo‘q')).toBeTruthy();
  });
});

describe('PasswordInput', () => {
  it('the eye shows and hides the same text', async () => {
    await renderWithProviders(<PasswordInput testID="p" value="sir" onChangeText={() => {}} />);
    expect(screen.getByTestId('p').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText('Parolni ko‘rsatish'));
    expect(screen.getByTestId('p').props).toMatchObject({ secureTextEntry: false, value: 'sir' });
    await fireEvent.press(screen.getByLabelText('Parolni yashirish'));
    expect(screen.getByTestId('p').props.secureTextEntry).toBe(true);
    const eye = StyleSheet.flatten(screen.getByTestId('p-eye').props.style);
    expect(Math.min(eye.width as number, eye.height as number)).toBeGreaterThanOrEqual(44);
  });
});

// The worklets' mock drops scroll handlers; this keeps the one Screen registers.
let mockHandlers: { onScroll: (e: unknown) => void; onMomentumEnd: (e: unknown) => void };
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual('react-native-reanimated'),
  __esModule: true,
  default: jest.requireActual('react-native-reanimated').default,
  runOnJS: (f: unknown) => f,
  useAnimatedScrollHandler: (h: typeof mockHandlers) => {
    mockHandlers = h;
    return () => {};
  },
}));

describe('Screen onScroll', () => {
  it('at most one report in 100 ms, and the last position when it stops', async () => {
    const seen: number[] = [];
    let now = 1000;
    const clock = jest.spyOn(Date, 'now').mockImplementation(() => now);
    await renderWithProviders(
      <Screen onScroll={(y) => seen.push(y)}>
        <RNText>x</RNText>
      </Screen>,
    );
    const at = (y: number) => ({ contentOffset: { y } });
    for (const [t, y] of [[1000, 10], [1030, 20], [1060, 30], [1110, 40], [1120, 50]]) {
      now = t;
      mockHandlers.onScroll(at(y));
    }
    mockHandlers.onMomentumEnd(at(55));
    expect(seen).toEqual([10, 40, 55]);
    clock.mockRestore();
  });
});
