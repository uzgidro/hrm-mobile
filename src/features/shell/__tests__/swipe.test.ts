import { swipeBackAllowed, swipeTurn } from '../utils/swipe';

describe('swipeTurn', () => {
  it('goes in the direction of the finger', () => {
    expect(swipeTurn(-200, -100, 390, true, true)).toBe(1);
    expect(swipeTurn(200, 100, 390, true, true)).toBe(-1);
  });

  it('a short slow drag stays, a short fast one turns', () => {
    expect(swipeTurn(-60, -100, 390, true, true)).toBe(0);
    expect(swipeTurn(-60, -900, 390, true, true)).toBe(1);
  });

  it('stays when thrown back towards the start', () => {
    expect(swipeTurn(-200, 900, 390, true, true)).toBe(0);
  });

  it('has nowhere to go from the first and the last tab', () => {
    expect(swipeTurn(300, 900, 390, false, true)).toBe(0);
    expect(swipeTurn(-300, -900, 390, true, false)).toBe(0);
  });
});

it('a form does not close on a swipe, an ordinary page does', () => {
  expect(swipeBackAllowed('create-leave')).toBe(false);
  expect(swipeBackAllowed('leave-detail')).toBe(true);
});
