import { INITIAL_BOARD, getGameStatus, simulateMove } from '../../engine/chessEngine';
import { backRankOrder, isStandardStart } from '../../engine/shuffle';
import {
  MAX_STARS, STAGES, buildStageBoard, clearedStageCount, followupStarChallenge, getStage, isStageUnlocked,
  nextStageId, nextStarChallenge, restartStageBoard, restoreStageShuffle, stageStarChallenge, starGoal, starsFor,
} from '../stages';

describe('campaign stages', () => {
  it('shuffles the back ranks together and preserves each stage handicap', () => {
    for (const stage of STAGES) {
      for (const seed of [0, 0.3, 0.7, 0.9999]) {
        const board = buildStageBoard(stage, true, () => seed);
        expect(board[4]).not.toEqual(INITIAL_BOARD[4]);
        expect(board.flat().sort()).toEqual(buildStageBoard(stage).flat().sort());
        expect(board[0]).toEqual(board[4].map(piece => {
          const red = 'b' + piece![1];
          return stage.removed.includes(red) ? null : red;
        }));
        expect(getGameStatus('w', board)).toBe('playing');
      }
    }
  });
  it('restores both sides and the stage handicap using just the five back rank letters', () => {
    for (const stage of STAGES) {
      for (const seed of [0.01, 0.35, 0.7, 0.9]) {
        const board = buildStageBoard(stage, true, () => seed);
        const restored = restoreStageShuffle(stage, backRankOrder(board))!;
        expect(restored).toEqual(board);
        restored[1][0] = null;
        expect(board[1][0]).toBe('bP');
        expect(INITIAL_BOARD[1][0]).toBe('bP');
      }
    }
  });

  it('never restores a standard, incomplete or malformed shuffle', () => {
    for (const order of [undefined, null, 12345, ['NRBQK'], 'RNBQK', 'NRBQ', 'NRBQKK', 'NRBQQ', 'nr bq', 'NRBPK']) {
      expect(restoreStageShuffle(STAGES[0], order)).toBeNull();
    }
  });

  it('replays the last opening without drawing a new layout, even after a capture', () => {
    const noDraw = () => { throw new Error('Unexpected reshuffle'); };
    for (const stage of STAGES) {
      for (const shuffle of [false, true]) {
        const opening = buildStageBoard(stage, shuffle, () => 0.01);
        const moved = simulateMove(opening, { fromR: 3, fromC: 0, toR: 2, toC: 0 });
        const captured = simulateMove(moved, { fromR: 1, fromC: 1, toR: 2, toC: 0 });
        const retry = restartStageBoard(stage, opening, 'same', noDraw);
        expect(retry).not.toEqual(captured);
        expect(retry).toEqual(buildStageBoard(stage, shuffle, () => 0.01));
        expect(restartStageBoard(stage, retry, 'league', noDraw)).toEqual(buildStageBoard(stage));
      }
    }
  });

  it('deals a different nonstandard layout even when the random draw repeats', () => {
    for (const stage of STAGES) {
      for (const seed of [0, 0.3, 0.68, 0.9, 0.9999]) {
        const opening = buildStageBoard(stage, true, () => seed);
        const fresh = restartStageBoard(stage, opening, 'shuffle', () => seed);
        expect(opening).toEqual(buildStageBoard(stage, true, () => seed));
        expect(fresh[4]).not.toEqual(opening[4]);
        expect(isStandardStart(fresh)).toBe(false);
        expect(fresh[0]).toEqual(fresh[4].map(piece => {
          const red = 'b' + piece![1];
          return stage.removed.includes(red) ? null : red;
        }));
        expect(restartStageBoard(stage, fresh, 'same')).toEqual(fresh);
      }
    }
  });

  it('has 20 stages numbered 1..20 with stronger AI in later capsules', () => {
    expect(STAGES.map(s => s.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(MAX_STARS).toBe(60);
    const depths = STAGES.map(s => s.ai.depth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
  });

  it('keeps mistake rates between 0 and 1 and goals growing over time', () => {
    for (const stage of STAGES) {
      expect(stage.ai.blunder ?? 0).toBeGreaterThanOrEqual(0);
      expect(stage.ai.blunder ?? 0).toBeLessThan(1);
    }
    const pars = STAGES.map(s => s.par);
    expect(pars).toEqual([...pars].sort((a, b) => a - b));
  });

  it('ends every capsule with the full starting position', () => {
    for (const stage of STAGES.filter(s => s.id % 5 === 0)) {
      expect(buildStageBoard(stage)).toEqual(INITIAL_BOARD);
    }
  });

  it('removes only red pieces and keeps both kings', () => {
    for (const stage of STAGES) {
      const board = buildStageBoard(stage);
      const blue = board.flat().filter(p => p?.startsWith('w'));
      expect(blue).toHaveLength(10);
      expect(board.flat()).toContain('bK');
      expect(getGameStatus('w', board)).toBe('playing');
    }
  });

  it('awards stars by moves used', () => {
    const stage = getStage(1)!;
    expect(starsFor(stage, stage.par)).toBe(3);
    expect(starsFor(stage, stage.par + 1)).toBe(2);
    expect(starsFor(stage, stage.par + 6)).toBe(2);
    expect(starsFor(stage, stage.par + 7)).toBe(1);
  });

  it('caps the reward at two stars once undo is used', () => {
    const stage = getStage(1)!;
    expect(starsFor(stage, stage.par, 1)).toBe(2);
    expect(starsFor(stage, stage.par + 7, 3)).toBe(1);
  });

  it('keeps the last eligible move, then switches the live goal without showing zero', () => {
    for (const stage of STAGES) {
      const { par } = stage;
      expect(starGoal(stage, 0)).toEqual({ stars: 3, remaining: par });
      expect(starGoal(stage, par - 1)).toEqual({ stars: 3, remaining: 1 });
      expect(starGoal(stage, par)).toEqual({ stars: 2, remaining: 6 });
      expect(starGoal(stage, par + 5)).toEqual({ stars: 2, remaining: 1 });
      expect(starGoal(stage, par + 6)).toEqual({ stars: 1, remaining: null });
    }
  });

  it('counts down to the same two-star limit after any help, including a rewind', () => {
    for (const stage of STAGES) {
      expect(starGoal(stage, 0, 1)).toEqual({ stars: 2, remaining: stage.par + 6 });
      expect(starGoal(stage, stage.par - 1, 3)).toEqual({ stars: 2, remaining: 7 });
      expect(starGoal(stage, stage.par + 5, 1)).toEqual({ stars: 2, remaining: 1 });
      expect(starGoal(stage, stage.par + 6, 2)).toEqual({ stars: 1, remaining: null });
    }
  });

  it('matches the actual reward through the last move of each goal on every stage', () => {
    for (const stage of STAGES) {
      for (const help of [0, 1]) {
        for (let used = 0; used <= stage.par + 7; used++) {
          const { stars, remaining } = starGoal(stage, used, help);
          expect(starsFor(stage, used + 1, help)).toBe(stars);
          if (remaining === null) {
            expect(stars).toBe(1);
          } else {
            expect(remaining).toBeGreaterThan(0);
            expect(starsFor(stage, used + remaining, help)).toBe(stars);
            expect(starsFor(stage, used + remaining + 1, help)).toBe(stars - 1);
          }
        }
      }
    }
  });

  it('points "continue" at the first unlocked stage not yet cleared', () => {
    expect(nextStageId({})).toBe(1);
    expect(nextStageId({ 1: 3, 2: 1 })).toBe(3);
    expect(clearedStageCount({ 1: 3, 2: 1 })).toBe(2);
    const all = Object.fromEntries(STAGES.map(s => [s.id, 1]));
    expect(nextStageId(all)).toBeNull();
    expect(clearedStageCount(all)).toBe(20);
  });

  it('unlocks a stage after the previous one is cleared', () => {
    expect(isStageUnlocked({}, 1)).toBe(true);
    expect(isStageUnlocked({}, 2)).toBe(false);
    expect(isStageUnlocked({ 1: 1 }, 2)).toBe(true);
    expect(isStageUnlocked({ 1: 3 }, 3)).toBe(false);
  });
});

describe('next star challenge', () => {
  it('matches both star thresholds in every stage, including the first turn after the deadline', () => {
    for (const stage of STAGES) {
      for (const current of [1, 2]) {
        const campaign = { [stage.id - 1]: 3, [stage.id]: current };
        const best = stage.par + (current === 1 ? 7 : 1);
        const challenge = stageStarChallenge(stage, campaign, { [stage.id]: best })!;
        expect(challenge).toEqual({ stage, best, target: best - 1, stars: current + 1 });
        expect(starsFor(stage, challenge.target)).toBe(challenge.stars);
        expect(starsFor(stage, challenge.target + 1)).toBe(current);
      }
    }
  });

  it('chooses the smallest improvement, then the higher star goal, then the earlier stage', () => {
    const campaign = { 1: 1, 2: 2, 3: 2 };
    const records = { 1: 14, 2: 9, 3: 10 };
    expect(nextStarChallenge(campaign, records, 5)).toEqual({ stage: getStage(1), best: 14, target: 13, stars: 2 });
    expect(nextStarChallenge(campaign, { ...records, 1: 15 }, 5)).toEqual({ stage: getStage(2), best: 9, target: 7, stars: 3 });
    expect(nextStarChallenge(campaign, { ...records, 3: 9 }, 5)).toEqual({ stage: getStage(3), best: 9, target: 8, stars: 3 });
  });

  it('uses the saved star count even when the measured best is from a slower win', () => {
    expect(nextStarChallenge({ 1: 2 }, { 1: 14 }, 5)).toEqual({ stage: getStage(1), best: 14, target: 7, stars: 3 });
  });

  it('skips locked stages, stages outside the edition and stages with all three stars', () => {
    expect(nextStarChallenge({ 2: 2 }, { 2: 8 }, 5)).toBeNull();
    const campaign = { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2 };
    const records = { 1: 8, 6: 12 };
    expect(nextStarChallenge(campaign, records, 5)).toBeNull();
    expect(nextStarChallenge(campaign, records, 6)).toEqual({ stage: getStage(6), best: 12, target: 11, stars: 3 });
  });

  it('never guesses missing records or suggests a goal already reached', () => {
    expect(nextStarChallenge({ 1: 1, 2: 2 }, {}, 5)).toBeNull();
    expect(nextStarChallenge({}, { 1: 14 }, 5)).toBeNull();
    expect(nextStarChallenge({ 1: 1 }, { 1: 13 }, 5)).toBeNull();
    for (const best of [0, -1, 7, 7.5, 41, NaN, Infinity]) {
      expect(nextStarChallenge({ 1: 2 }, { 1: best }, 5)).toBeNull();
    }
  });
});

describe('follow-up star challenge', () => {
  const stage = getStage(1)!;
  const progress = (stars: number, best: number) => ({
    campaign: { 1: stars, 2: 1, 3: 2 }, bestMoves: { 1: best, 2: 15, 3: 11 },
  });

  it.each([
    [2, 8, 3, 7],
    [1, 14, 2, 8],
    [3, 7, 3, 5],
  ])('offers a different rival after %i stars in %i moves → %i stars in %i moves', (stars, best, earned, moves) => {
    const after = progress(earned, moves);
    expect(followupStarChallenge(stage, progress(stars, best), after, 5))
      .toEqual({ stage: getStage(2), best: 15, target: 13, stars: 2 });
    // 별 1개에서 2개로 올린 판은 앨범에서는 여전히 같은 상대가 가장 가깝다.
    if (earned === 2) expect(nextStarChallenge(after.campaign, after.bestMoves, 5)?.stage.id).toBe(1);
  });

  it('skips first measurements, review wins, ties and improvements short of the star goal', () => {
    expect(followupStarChallenge(stage, { campaign: { 1: 2 }, bestMoves: {} }, progress(3, 7), 5)).toBeNull();
    expect(followupStarChallenge(stage, progress(1, 14), progress(2, 14), 5)).toBeNull();
    expect(followupStarChallenge(stage, progress(3, 6), progress(3, 6), 5)).toBeNull();
    expect(followupStarChallenge(stage, progress(1, 16), progress(1, 14), 5)).toBeNull();
    expect(followupStarChallenge(stage, progress(2, 12), progress(2, 8), 5)).toBeNull();
  });

  it('uses updated records and offers nothing if the only other candidate is outside the edition', () => {
    const before = progress(2, 8);
    const after = { campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 6: 2 }, bestMoves: { 1: 7, 6: 12 } };
    expect(followupStarChallenge(stage, before, after, 5)).toBeNull();
    expect(followupStarChallenge(stage, before, after, 20))
      .toEqual({ stage: getStage(6), best: 12, target: 11, stars: 3 });
    expect(followupStarChallenge(stage, progress(1, 14), progress(2, 8), 1)).toBeNull();
  });
});
