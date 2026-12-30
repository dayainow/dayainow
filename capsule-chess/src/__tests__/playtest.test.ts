import { observe, startSample } from '../playtest';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

const at = (seconds: number) => new Date(2026, 11, 31, 23, 59, seconds);

it('counts first moves and solves in the daily follow-up separately from warmups and the daily streak', () => {
  const old = JSON.parse(JSON.stringify({ ...startSample(at(0)), dailyPracticeMoves: undefined, dailyPracticeSolves: undefined }));
  const daily = observe(old, 'daily_solved', { number: 1 }, at(1));
  expect(observe(daily, 'practice_open', { number: 1 }, at(2))).toBe(daily);
  expect(observe(daily, 'practice_solved', { number: 1, dailyChain: false }, at(3))).toBe(daily);
  const played = observe(daily, 'daily_practice_move', { number: 2 }, at(4));
  const solved = observe(played, 'practice_solved', { number: 2, dailyChain: true }, at(5));
  expect(solved).toMatchObject({ dailyPracticeMoves: 1, dailyPracticeSolves: 1, solvedDays: [0], starts: 0 });
});

it('separates looking at a set, equipping it and making a league move', () => {
  let sample = startSample(at(0));
  sample = observe(sample, 'skin_preview', { skin: 'grove' }, at(1));
  sample = observe(sample, 'skin_preview', { skin: 'stellar' }, at(2));
  sample = observe(sample, 'skin_equip', { skin: 'stellar' }, at(3));
  sample = observe(sample, 'stage_start', { stage: 2 }, at(4));
  expect(sample.skins.stellar).toEqual({ previews: 1, trials: 0, equips: 1, games: 0 });
  sample = observe(sample, 'stage_first_move', { stage: 2, skin: 'stellar', revenge: true }, at(5));
  sample = observe(sample, 'stage_end', { stage: 2, result: 'win', revenge: true }, at(8));
  sample = observe(sample, 'stage_first_move', { stage: 2 }, at(9));
  expect(sample).toMatchObject({
    revengeMoves: 1, comebackWins: 1,
    skins: { grove: { previews: 1, equips: 0, games: 0 }, stellar: { previews: 1, equips: 1, games: 1 } },
  });
  expect(observe(sample, 'skin_preview', { skin: 'grove' }, new Date(2027, 0, 8))).toBe(sample);
});

it('keeps trials separate from league games and extends older counters without losing visits', () => {
  const previous = startSample(at(0));
  const old = JSON.parse(JSON.stringify({ ...previous, skins: { stellar: { previews: 5, equips: 2, games: 1 } } }));
  const kept = observe(old, 'skin_trial', { skin: 'stellar' }, at(1));
  const fresh = observe(kept, 'skin_trial', { skin: 'dragon' }, at(2));
  expect(fresh.skins.stellar).toEqual({ trials: 1, previews: 5, equips: 2, games: 1 });
  expect(fresh.skins.dragon).toEqual({ trials: 1, previews: 0, equips: 0, games: 0 });
  expect(fresh.visits).toEqual([0]);
  expect(fresh.starts).toBe(0);
  expect(fresh.firstMoveSec).toBeNull();
});

it('counts another game on its first move, keeping rematches out of the first-battle numbers', () => {
  let sample = startSample(at(0));
  const send = (event: string, props: Record<string, unknown>) => {
    sample = observe(sample, event, props, at(1));
  };
  send('stage_end', { stage: 1, result: 'win' });
  send('stage_start', { stage: 1, shuffle: true });
  expect(sample.shuffleMoves).toBe(0);
  send('stage_first_move', { stage: 1, shuffle: true, followup: 'shuffle' });
  send('stage_end', { stage: 1, shuffle: true, result: 'win' });
  send('stage_first_move', { stage: 2, followup: 'next' });
  send('stage_first_move', { stage: 2, followup: 'retry' });
  send('stage_first_move', { stage: 1, shuffle: true });
  expect(sample).toMatchObject({
    starts: 0, wins: 1, firstMoveSec: null, leagueWins: 1, shuffleWins: 1,
    nextMoves: 1, shuffleMoves: 1, retryMoves: 1,
  });
});

it('measures the first finish separately from a later win after review', () => {
  const stage = { stage: 1 };
  let result = observe(startSample(at(0)), 'stage_start', stage, at(1));
  result = observe(result, 'stage_first_move', stage, at(7));
  result = observe(result, 'stage_end', { ...stage, result: 'draw' }, at(40));
  result = observe(result, 'stage_start', { ...stage, source: 'review' }, at(45));
  result = observe(result, 'stage_first_move', stage, at(47));
  result = observe(result, 'stage_end', { ...stage, result: 'win' }, at(52));
  result = observe(result, 'stage_end', { stage: 2, result: 'win' }, at(77));
  expect(result).toMatchObject({
    starts: 2, finishes: 2, reviewRetries: 1, wins: 1, firstMoveSec: 7, firstFinishSec: 40, firstWinSec: 52,
  });
});

it('counts local return and puzzle days once, including D7 but excluding D8', () => {
  let result = startSample(at(0));
  for (const date of [1, 1, 7, 8]) {
    const now = new Date(2027, 0, date);
    result = observe(result, 'app_open', {}, now);
    result = observe(result, 'daily_open', { solved: date === 7 }, now);
    if (date === 1) result = observe(result, 'daily_solved', {}, now);
  }
  expect(result).toMatchObject({ visits: [0, 1, 7], puzzleDays: [1], solvedDays: [1] });
});
