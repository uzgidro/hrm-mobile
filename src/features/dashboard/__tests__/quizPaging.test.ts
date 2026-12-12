import { homeQuizTopQuery, QUIZ_PAGE_SIZE, type QuizTop } from '../api/queries';

// The next-page rule of «Eng zukko xodimlar». It also runs while the home screen
// renders, so an odd answer must yield "no next page", never a throw.
const nextOf = (last: unknown) => {
  const { getNextPageParam } = homeQuizTopQuery(undefined);
  return getNextPageParam(last as QuizTop, [last as QuizTop], 0, [0]);
};
const page = (offset: number, count: number, total: number): QuizTop => ({
  enabled: true,
  total,
  offset,
  items: Array.from({ length: count }, (_, i) => ({ rank: offset + i + 1 }) as QuizTop['items'][number]),
});

describe('quiz paging', () => {
  it('asks for the next twenty until the total is in', () => {
    expect(nextOf(page(0, QUIZ_PAGE_SIZE, 45))).toBe(20);
    expect(nextOf(page(20, QUIZ_PAGE_SIZE, 45))).toBe(40);
    expect(nextOf(page(40, 5, 45))).toBeUndefined();
  });

  it('stops where the quiz is off or the page is empty', () => {
    expect(nextOf({ ...page(0, 20, 45), enabled: false })).toBeUndefined();
    expect(nextOf(page(0, 0, 45))).toBeUndefined();
  });

  it('an answer without items (the smoke run answers []) is no next page, not a crash', () => {
    for (const odd of [[], {}, null, undefined]) expect(() => nextOf(odd)).not.toThrow();
    expect(nextOf([])).toBeUndefined();
  });
});
