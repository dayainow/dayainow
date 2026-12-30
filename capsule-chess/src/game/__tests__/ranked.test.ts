import { INITIAL_BOARD } from '../../engine/chessEngine';
import { isStandardStart, shuffledBoard } from '../../engine/shuffle';
import {
  START_RATING,
  expectedScore,
  nextTier,
  opponentFor,
  rankedPreview,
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

describe('ranked preview', () => {
  it('shows promotion at the exact threshold and uses the new K factor after game ten', () => {
    expect(rankedPreview(879, 9, 0.5)).toMatchObject({ gain: 21, winRating: 900, promotion: 'silver' });
    expect(rankedPreview(879, 10, 0.5)).toMatchObject({ gain: 13, winRating: 892, promotion: null });
  });

  it('uses the announced opponent for the gain and shuffles only after earning gold', () => {
    const easy = rankedPreview(1085, 10, 0.01);
    const hard = rankedPreview(1085, 10, 0.99);
    expect(easy).toMatchObject({ opponent: { rating: 1000 }, promotion: null, shuffle: false });
    expect(hard).toMatchObject({ opponent: { rating: 1200 }, promotion: 'gold', shuffle: false });
    expect(hard.gain).toBeGreaterThan(easy.gain);
    expect(rankedPreview(hard.winRating, 11, 0.99).shuffle).toBe(true);
  });

  it('keeps a score target at master even when the gain is just one point', () => {
    expect(rankedPreview(2300, 30, 0.5)).toMatchObject({ gain: 1, winRating: 2301, promotion: null });
  });
});

describe('ranked rematches', () => {
  it('offers the same beatable rival and computes the win against that rival even after a reload', () => {
    const loss = { opponent: 800, repeated: false };
    const rematch = rankedPreview(873, 10, 0.99, loss);
    expect(rematch).toMatchObject({ opponent: { rating: 800 }, revenge: true, gain: 10, winRating: 883 });
    expect(rankedPreview(873, 10, 0.01, loss)).toEqual(rematch);
    expect(rankedPreview(873, 10, 0.99)).toMatchObject({ opponent: { rating: 1000 }, revenge: false, gain: 16 });
  });

  it('brings a stronger opponent back to the nearest level without marking a different rival as a rematch', () => {
    const preview = rankedPreview(888, 10, 0.99, { opponent: 1000, repeated: false });
    expect(preview).toMatchObject({ opponent: { rating: 900 }, revenge: false, winRating: 900, promotion: 'silver' });
  });

  it('uses the low end of the matching range after repeated defeats without changing the board rules', () => {
    const first = rankedPreview(1110, 12, 0.5, { opponent: 1100, repeated: false });
    const second = rankedPreview(1110, 12, 0.5, { opponent: 1100, repeated: true });
    expect(first).toMatchObject({ opponent: { rating: 1100 }, revenge: true, shuffle: true });
    expect(second).toMatchObject({ opponent: { rating: 1000 }, revenge: false, shuffle: true });
    expect(second.opponent).toBe(opponentFor(1110, () => 0));
    expect(rankedPreview(100, 30, 0, { opponent: 500, repeated: true }).opponent.rating).toBe(500);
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
