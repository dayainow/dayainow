import { INITIAL_BOARD } from '../../engine/chessEngine';
import { isStandardStart, shuffledBoard } from '../../engine/shuffle';
import {
  START_RATING,
  expectedScore,
  nextTier,
  opponentFor,
  ratingChange,
  seasonKey,
  seasonNumber,
  softReset,
  tierFor,
  tierProgress,
  usesShuffle,
} from '../ranked';

describe('tiers', () => {
  it('starts in bronze and climbs at each threshold', () => {
    expect(tierFor(START_RATING).id).toBe('bronze');
    expect(tierFor(899).id).toBe('bronze');
    expect(tierFor(900).id).toBe('silver');
    expect(tierFor(1100).id).toBe('gold');
    expect(tierFor(1699).id).toBe('diamond');
    expect(tierFor(2400).id).toBe('master');
  });

  it('shows how close the next tier is', () => {
    expect(tierProgress(1000)).toBeCloseTo(0.5);
    expect(nextTier(1000)?.id).toBe('gold');
    expect(tierProgress(1800)).toBe(1);
    expect(nextTier(1800)).toBeNull();
  });

  it('shuffles the start from gold', () => {
    expect(usesShuffle(1099)).toBe(false);
    expect(usesShuffle(1100)).toBe(true);
  });
});

describe('rating changes', () => {
  it('splits the expected score between both sides', () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5);
    expect(expectedScore(1200, 1000) + expectedScore(1000, 1200)).toBeCloseTo(1);
  });

  it('moves more during the first 10 games', () => {
    expect(ratingChange(800, 800, 'win', 0)).toBe(20);
    expect(ratingChange(800, 800, 'loss', 0)).toBe(-20);
    expect(ratingChange(800, 800, 'win', 10)).toBe(12);
    expect(ratingChange(800, 800, 'draw', 10)).toBe(0);
  });

  it('rewards beating stronger opponents and always moves on a result', () => {
    expect(ratingChange(800, 1200, 'win', 20)).toBeGreaterThan(ratingChange(800, 800, 'win', 20));
    expect(ratingChange(1700, 500, 'win', 20)).toBe(1);
    expect(ratingChange(500, 1700, 'loss', 20)).toBe(-1);
  });

  it('picks an opponent near the player', () => {
    const middle = () => 0.5; // 흔들기 없음
    expect(opponentFor(800, middle).rating).toBe(800);
    expect(opponentFor(1240, middle).rating).toBe(1200);
    expect(opponentFor(3000, middle).rating).toBe(1700);
    expect(opponentFor(100, middle).rating).toBe(500);
  });
});

describe('seasons', () => {
  it('uses the calendar month as the season', () => {
    expect(seasonKey(new Date(2026, 10, 30))).toBe('2026-11');
    expect(seasonNumber('2026-10')).toBe(1);
    expect(seasonNumber('2027-01')).toBe(4);
    expect(seasonNumber('2026-01')).toBe(1);
  });

  it('pulls high ratings halfway back to the start', () => {
    expect(softReset(1700)).toBe(1250);
    expect(softReset(START_RATING)).toBe(START_RATING);
    expect(softReset(600)).toBe(600);
  });
});

describe('capsule shuffle', () => {
  it('mirrors the same back rank for both teams and keeps the pawns', () => {
    for (const seed of [0, 0.2, 0.5, 0.8]) {
      const board = shuffledBoard(() => seed);
      const white = board[4].map(p => p![1]);
      expect(board[0].map(p => p![1])).toEqual(white);
      expect([...white].sort()).toEqual(['B', 'K', 'N', 'Q', 'R']);
      expect(board[1].every(p => p === 'bP') && board[3].every(p => p === 'wP')).toBe(true);
      expect(board[2].every(p => p === null)).toBe(true);
      expect(isStandardStart(board)).toBe(false);
    }
  });

  it('never returns the standard start', () => {
    // 매번 제자리를 고르는 난수면 기본 배치가 되므로 앞의 둘을 바꿔야 함
    expect(isStandardStart(shuffledBoard(() => 0.9999))).toBe(false);
    expect(isStandardStart(INITIAL_BOARD)).toBe(true);
  });
});
