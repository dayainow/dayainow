import { canForceMate, findMatingMoves } from '../../engine/mateSolver';
import { applyPracticeSolve, emptyProgress, hasPracticeStar, totalStars } from '../../storage/progress';
import bank from '../bank.json';
import practice from '../practice.json';
import {
  PRACTICE_COUNT, PRACTICE_SECTIONS, drawPracticeTrio, getPracticePuzzle, isPracticeUnlocked, nextPracticeNumber,
  practiceStarProgress, scoreTrioPuzzle, startTrioRound, warmupNumber,
} from '../practice';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

describe('puzzle dojo bank', () => {
  it('never repeats a daily puzzle and has no duplicates', () => {
    const daily = new Set(bank.puzzles.map(p => p.b));
    const boards = practice.puzzles.map(p => p.b);
    expect(new Set(boards).size).toBe(boards.length);
    expect(boards.some(b => daily.has(b))).toBe(false);
  });

  it('goes from easy to hard: mate in 1, then 2, then 3', () => {
    expect(PRACTICE_SECTIONS.map(s => s.mateIn)).toEqual([1, 2, 3]);
    expect(PRACTICE_SECTIONS[0].from).toBe(1);
    expect(PRACTICE_SECTIONS[PRACTICE_SECTIONS.length - 1].to).toBe(PRACTICE_COUNT);
  });

  // 구간마다 앞쪽 몇 개를 다시 풀어 봄 (생성기 조건 확인)
  it.each(PRACTICE_SECTIONS.flatMap(s => [s.from, s.from + 1]))('puzzle #%i is a unique mate', number => {
    const puzzle = getPracticePuzzle(number)!;
    expect(canForceMate(puzzle.board, 'w', puzzle.mateIn - 1)).toBe(false);
    expect(findMatingMoves(puzzle.board, 'w', puzzle.mateIn)).toHaveLength(1);
  });
});

describe('three-puzzle challenge', () => {
  it('keeps the middle star in place while replaying the first and last puzzles', () => {
    const original = [false, true, false];
    const retry = startTrioRound(original);
    expect(retry.order).toEqual([0, 2]);
    const scores = scoreTrioPuzzle(retry, true);
    expect(scores).toEqual([true, true, false]);
    const missed = scoreTrioPuzzle({ ...retry, scores, step: 1 }, false);
    expect(missed).toEqual([true, true, false]);
    const last = startTrioRound(missed);
    expect(last.order).toEqual([2]);
    expect(scoreTrioPuzzle(last, true)).toEqual([true, true, true]);
    expect(original).toEqual([false, true, false]);
    expect(startTrioRound()).toEqual({ order: [0, 1, 2], scores: [false, false, false], step: 0 });
  });

  it('keeps earned stars across repeated misses in the same slot', () => {
    const retry = startTrioRound([true, false, true]);
    expect(retry.order).toEqual([1]);
    const again = startTrioRound(scoreTrioPuzzle(retry, false));
    expect(again).toEqual(retry);
    expect(scoreTrioPuzzle(again, true)).toEqual([true, true, true]);
  });

  it.each([10, PRACTICE_COUNT])('draws three distinct puzzles without reusing the previous set (limit %i)', limit => {
    for (const pick of [0, 0.5, 0.99999]) {
      const first = drawPracticeTrio(limit, [], () => pick);
      const second = drawPracticeTrio(limit, first, () => pick);
      const numbers = [...first, ...second].map(p => p.number);
      expect(new Set(numbers).size).toBe(6);
      expect(numbers.every(n => n >= 1 && n <= limit)).toBe(true);
      for (const trio of [first, second]) {
        expect(trio.map(p => p.mateIn)).toEqual(limit === 10 ? [1, 1, 1] : [1, 2, 3]);
        for (const p of trio) expect(p).toEqual(getPracticePuzzle(p.number));
      }
    }
  });

  it('never substitutes a locked puzzle when there are too few candidates', () => {
    expect(() => drawPracticeTrio(2)).toThrow(RangeError);
  });
});

describe('puzzle dojo progress', () => {
  const through = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, { attempts: 1, hints: 0 }]));

  it.each([10, PRACTICE_COUNT])('counts the last star in the %i-puzzle edition only once', limit => {
    const saved = { ...emptyProgress(), practice: through(limit) };
    saved.practice[1] = { attempts: 2, hints: 0 };
    const stars = (progress: typeof saved) => practiceStarProgress(progress.practice, limit).stars;
    expect(stars(saved)).toBe(limit - 1);
    expect(stars(applyPracticeSolve(saved, 1, 1, 1))).toBe(limit - 1);
    const completed = applyPracticeSolve(saved, 1, 1, 0);
    expect(stars(completed)).toBe(limit);
    expect(stars(applyPracticeSolve(completed, 1, 1, 0))).toBe(limit);
    expect(practiceStarProgress(completed.practice).stars).toBe(limit);
    expect(practiceStarProgress(completed.practice, 10).stars).toBe(10);
  });

  it('collects missed stars in order without changing the next unsolved puzzle', () => {
    const first = { ...emptyProgress(), practice: through(5) };
    first.practice[2] = { attempts: 1, hints: 1 };
    first.practice[4] = { attempts: 3, hints: 0 };
    expect(practiceStarProgress(first.practice)).toEqual({ solved: 5, stars: 3, nextStar: 2 });
    const missed = applyPracticeSolve(first, 2, 2, 0);
    expect(practiceStarProgress(missed.practice).nextStar).toBe(2);
    const retry = applyPracticeSolve(missed, 2, 1, 0);
    expect(practiceStarProgress(retry.practice)).toEqual({ solved: 5, stars: 4, nextStar: 4 });
    const done = applyPracticeSolve(retry, 4, 1, 0);
    expect(practiceStarProgress(done.practice)).toEqual({ solved: 5, stars: 5, nextStar: null });
    expect(nextPracticeNumber(done.practice)).toBe(6);
  });

  it('never suggests unplayed, locked or out-of-edition puzzles for stars', () => {
    expect(practiceStarProgress({})).toEqual({ solved: 0, stars: 0, nextStar: null });
    const records = through(11);
    records[11] = { attempts: 2, hints: 0 };
    expect(practiceStarProgress(records, 10)).toEqual({ solved: 10, stars: 10, nextStar: null });
    expect(practiceStarProgress(records).nextStar).toBe(11);
    delete records[10];
    expect(practiceStarProgress(records).nextStar).toBeNull();
    expect(practiceStarProgress(through(PRACTICE_COUNT)).nextStar).toBeNull();
  });

  it('stops at the edition limit and picks the earliest gap when returning from a daily', () => {
    const demo = through(10);
    expect(nextPracticeNumber(demo, 10)).toBeNull();
    expect(nextPracticeNumber(demo)).toBe(11);
    expect(nextPracticeNumber(through(PRACTICE_COUNT))).toBeNull();
    delete demo[4];
    expect(nextPracticeNumber(demo, 10)).toBe(4);
  });

  it('warms up on the next unsolved mate in one and rotates only within the open section', () => {
    expect(warmupNumber({}, 10, 12)).toBe(1);
    expect(warmupNumber(through(1), 10, 12)).toBe(2);
    expect(warmupNumber(through(10), 10, 12)).toBe(3);
    expect(warmupNumber(through(10), 10, -1)).toBe(10);
    const last = PRACTICE_SECTIONS[0].to;
    expect(warmupNumber(through(last - 1), PRACTICE_COUNT, last)).toBe(last);
    expect(warmupNumber(through(last), PRACTICE_COUNT, last)).toBe(1);
    expect(nextPracticeNumber(through(last))).toBe(last + 1);
  });

  it('opens puzzles one by one in order', () => {
    expect(isPracticeUnlocked({}, 1)).toBe(true);
    expect(isPracticeUnlocked({}, 2)).toBe(false);
    expect(isPracticeUnlocked({ 1: { attempts: 1, hints: 0 } }, 2)).toBe(true);
    expect(nextPracticeNumber({ 1: {}, 2: {} })).toBe(3);
  });

  it('credits existing clean solves without requiring a migration or repeated wins', () => {
    expect(hasPracticeStar(undefined)).toBe(false);
    expect(hasPracticeStar({ attempts: 1, hints: 0 })).toBe(true);
    expect(hasPracticeStar({ attempts: 1, hints: 1 })).toBe(false);
    expect(hasPracticeStar({ attempts: 2, hints: 0 })).toBe(false);
    const first = applyPracticeSolve(emptyProgress(), 1, 1, 0);
    expect(first.practice[1]).toEqual({ attempts: 1, hints: 0 });
    expect(applyPracticeSolve(first, 1, 2, 1)).toBe(first);
  });

  it('awards a replay star once and preserves the first attempt, unlocks and league stars', () => {
    const first = applyPracticeSolve(emptyProgress(), 4, 2, 1);
    expect(applyPracticeSolve(first, 4, 1, 1)).toBe(first);
    expect(applyPracticeSolve(first, 4, 2, 0)).toBe(first);
    const earned = applyPracticeSolve(first, 4, 1, 0);
    expect(first.practice[4]).toEqual({ attempts: 2, hints: 1 });
    expect(earned.practice[4]).toEqual({ attempts: 2, hints: 1, replayStar: true });
    expect(hasPracticeStar(earned.practice[4])).toBe(true);
    expect(applyPracticeSolve(earned, 4, 1, 0)).toBe(earned);
    expect(applyPracticeSolve(earned, 4, 3, 1)).toBe(earned);
    expect(isPracticeUnlocked(earned.practice, 5)).toBe(true);
    expect(isPracticeUnlocked(earned.practice, 6)).toBe(false);
    expect(totalStars(earned)).toBe(0);
    expect(earned.daily).toEqual(first.daily);
  });
});
