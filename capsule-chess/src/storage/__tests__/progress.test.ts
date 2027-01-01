import AsyncStorage from '@react-native-async-storage/async-storage';
import { medalChallenge, medalRetryMatch, photoRetryMatch } from '../../campaign/skins';
import { rankedPreview } from '../../game/ranked';
import { findMatingMoves } from '../../engine/mateSolver';
import { HIGHLIGHT_LIMIT, PIN_LIMIT, canRematchHighlight, closeRematchTarget, highlightStatus, nextUnfinished, readHighlights, rematchPace, rematchTarget,
  pinnedRematch, saveHighlight, shuffleBest, unpackHighlight } from '../../puzzles/highlights';
import { getPracticePuzzle } from '../../puzzles/practice';
import {
  applyAchievements,
  applyDailySolve,
  applyRankedResult,
  applySeason,
  applyLessonDone,
  applyStageResult,
  backfillAchievements,
  currentStreak,
  emptyProgress,
  equipSkin,
  loadLatestProgress,
  loadProgress,
  recordDailySolve,
  recordHighlightAnswer,
  recordLessonDone,
  recordLeagueResult,
  recordOnboarded,
  recordRankedResult,
  recordStat,
  resetProgress,
  saveDailyCheckpoint,
  setHighlightPinned,
  totalStars,
} from '../progress';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

beforeEach(() => AsyncStorage.clear());

const recordStageResult = (id: number, stars: number) => recordLeagueResult(id, { outcome: 'win', stars, shuffle: false });
const shuffleWin = { outcome: 'win', stars: 0, shuffle: true } as const;
const loss = { outcome: 'lose', stars: 0, shuffle: false } as const;

describe('personal mate puzzles', () => {
  const league = { stageId: 5, shuffle: false, position: 'r.bqkppPppn.N..P.PPPR.BQK', from: 7, to: 3 };
  const mixed = { stageId: 5, shuffle: true, position: '.bk.rpqppBPnP.....PPN.QKR', from: 10, to: 6 };
  const win = { outcome: 'win', stars: 3, shuffle: false, finish: unpackHighlight(league) } as const;

  it('switches from beating a record to matching it for just one move', () => {
    expect(rematchPace(6, 3)).toEqual({ limit: 5, cue: null });
    expect(rematchPace(6, 4)).toEqual({ limit: 5, cue: 'beat' });
    expect(rematchPace(6, 5)).toEqual({ limit: 6, cue: 'match' });
    expect(rematchPace(6, 6)).toBeNull();
    expect(rematchPace(6, 7)).toBeNull();
    expect(rematchPace(undefined, 4)).toBeNull();
  });

  it.each([2, 3, 4])('only asks to match a short record of %i moves', best => {
    expect(rematchPace(best, best - 2)).toEqual({ limit: best, cue: null });
    expect(rematchPace(best, best - 1)).toEqual({ limit: best, cue: 'match' });
    expect(rematchPace(best, best)).toBeNull();
  });

  it('offers the same target only for an unassisted win one move over the goal', () => {
    expect(closeRematchTarget(5, 5, false)).toBe(4);
    expect(closeRematchTarget(4, 5, false)).toBe(4);
    expect(closeRematchTarget(4, 4, false)).toBeUndefined();
    expect(closeRematchTarget(5, 4, false)).toBeUndefined();
    expect(closeRematchTarget(5, 6, false)).toBeUndefined();
    expect(closeRematchTarget(5, 5, true)).toBeUndefined();
    expect(closeRematchTarget(undefined, 5, false)).toBeUndefined();
  });

  it('keeps a shuffle best per stage and setup, independently of regular play and answers', async () => {
    const order = 'NBQKR';
    const puzzle = { ...mixed, openingOrder: order, found: ['a3b4'], setupBest: 7 };
    const other = { ...league, shuffle: true, openingOrder: 'NRBQK', setupBest: 9 };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({
      campaign: { 4: 3, 5: 3 }, bestMoves: { 5: 8 }, highlights: [puzzle, other],
    }));
    const result = { ...shuffleWin, openingOrder: order, moves: 5 };
    await recordLeagueResult(4, result);
    await recordLeagueResult(5, { ...result, helped: true });
    await recordLeagueResult(5, { ...result, fromReview: true });
    await recordLeagueResult(5, { ...result, outcome: 'draw' });
    await recordLeagueResult(5, { ...result, outcome: 'lose' });
    await recordLeagueResult(5, { ...result, finish: unpackHighlight(mixed), helped: true });
    expect((await loadProgress()).highlights).toEqual([puzzle, other]);
    await Promise.all([recordLeagueResult(5, result), recordHighlightAnswer(mixed.position, 'c3b4'),
      recordLeagueResult(5, { ...result, moves: 6 })]);
    const saved = await loadLatestProgress();
    expect(saved.bestMoves).toEqual({ 5: 8 });
    expect(saved.highlights).toEqual([{ ...puzzle, found: ['a3b4', 'c3b4'], setupBest: 5 }, other]);
    expect(shuffleBest(saved.highlights, 4, order)).toBeUndefined();
    expect(shuffleBest(saved.highlights, 5, order)).toBe(5);
  });

  it('shares the move record across matching openings only, even when a replay is replaced', async () => {
    const openingOrder = 'NBQKR';
    const a = { ...mixed, openingOrder, setupBest: 6 };
    const b = { ...league, shuffle: true, openingOrder };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 5: 3 }, highlights: [a, b] }));
    await recordLeagueResult(5, { ...shuffleWin, openingOrder, moves: 5 });
    expect((await loadProgress()).highlights.map(h => h.setupBest)).toEqual([5, 5]);
    await recordLeagueResult(5, loss);
    await recordLeagueResult(5, { ...shuffleWin, openingOrder: 'NRBQK', finish: unpackHighlight(mixed), moves: 9 });
    expect((await loadProgress()).highlights.map(h => h.setupBest)).toEqual([9, 5]);
  });

  it('discards malformed move counts and avoids asking for a shorter finish on very short games', () => {
    for (const setupBest of [-1, 0, 2.5, '5', 41, null]) {
      const item = { ...mixed, openingOrder: 'NBQKR' };
      expect(readHighlights([{ ...item, setupBest }])).toEqual([item]);
    }
    expect(readHighlights([{ ...mixed, setupBest: 8 }, { ...league, setupBest: 6 }])).toEqual([mixed, league]);
    expect([2, 3, 4, 5, 10, 40].map(rematchTarget)).toEqual([2, 3, 4, 4, 9, 39]);
  });

  it('only offers quick matches for pinned, answered puzzles against a cleared rival', () => {
    const [item] = readHighlights([{ ...league, pinned: true, found: ['c4d5'] }]);
    const campaign = { 5: 1 };
    const best = { 5: 8 };
    expect(pinnedRematch(item, [item], campaign, best)).toEqual({ best: 8, target: 7 });
    expect(pinnedRematch(item, [item], campaign, { 5: 4 })).toEqual({ best: 4, target: 4 });
    expect(pinnedRematch(item, [item], campaign, {})).toEqual({ best: undefined, target: undefined });
    expect(pinnedRematch(item, [item], {}, best)).toBeNull();
    expect(pinnedRematch({ ...item, pinned: undefined }, [item], campaign, best)).toBeNull();
    expect(pinnedRematch({ ...item, found: [] }, [item], campaign, best)).toBeNull();
  });

  it('previews the fastest win for the same shuffle even with a second answer left', () => {
    const [item] = readHighlights([{ ...mixed, pinned: true, openingOrder: 'NBQKR', found: ['c3b4'], setupBest: 7 }]);
    const items = [item, { ...league, shuffle: true, openingOrder: 'NBQKR', setupBest: 6 },
      { ...item, openingOrder: 'NRBQK', setupBest: 4 }, { ...item, stageId: 4, setupBest: 3 }];
    expect(highlightStatus(item).done).toBe(false);
    expect(pinnedRematch(item, items, { 5: 3 }, { 5: 8 })).toEqual({ best: 6, target: 5 });
    const [legacy] = readHighlights([{ ...item, openingOrder: 'invalid' }]);
    expect(pinnedRematch(legacy, items, { 5: 3 }, { 5: 8 })).toEqual({ best: undefined, target: undefined });
  });

  it('reopens the winning shuffle, not the previous loss, after finding one valid answer', async () => {
    await recordStageResult(5, 3);
    await recordLeagueResult(5, { ...loss, shuffle: true, openingOrder: 'NRBQK' });
    await recordLeagueResult(5, { ...shuffleWin, finish: unpackHighlight(mixed), openingOrder: 'NBQKR' });
    const before = await loadLatestProgress();
    expect(before.highlights).toEqual([{ ...mixed, openingOrder: 'NBQKR' }]);
    expect(before.rivals[5].lostOrder).toBeUndefined();
    expect(canRematchHighlight(before.highlights[0], before.campaign)).toBe(false);
    await recordHighlightAnswer(mixed.position, 'c3b4');
    const saved = await loadLatestProgress();
    const item = saved.highlights[0];
    expect(item).toEqual({ ...mixed, openingOrder: 'NBQKR', found: ['c3b4'] });
    expect(canRematchHighlight(item, saved.campaign)).toBe(true);
    expect(canRematchHighlight(item, { 4: 3 })).toBe(false);
    for (const stars of [0, -1, 1.5, 4]) expect(canRematchHighlight(item, { 5: stars })).toBe(false);
  });

  it('keeps old puzzles and answers when the starting order is missing or invalid', () => {
    const old = { ...mixed, found: ['a3b4'] };
    for (const openingOrder of [undefined, null, 1, 'RNBQK', 'NNQKR', 'NBQKR!']) {
      const [item] = readHighlights([{ ...old, openingOrder }]);
      expect(item).toEqual(old);
      expect(canRematchHighlight(item, { 5: 1 })).toBe(true);
    }
    expect(readHighlights([{ ...league, openingOrder: 'NBQKR' }])).toEqual([league]);
    expect(canRematchHighlight(readHighlights([{ ...mixed, found: ['c4d5'] }])[0], { 5: 3 })).toBe(false);
  });

  it('merges distinct answers with queued writes and keeps them when a new win replaces the replay', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 5: 3 }, highlights: [mixed, league] }));
    const before = await loadProgress();
    const record = (key: string) => recordHighlightAnswer(mixed.position, key);
    await Promise.all([record('a3b4'), record('a3b4'), record('d2d3'), recordHighlightAnswer('unknown', 'c4d5')]);
    const partial = { ...mixed, found: ['a3b4'] };
    expect(await loadLatestProgress()).toEqual({ ...before, highlights: [partial, league] });
    expect(highlightStatus(partial)).toEqual({ found: 1, total: 2, done: false });
    await Promise.all([recordLeagueResult(5, loss), record('c3b4'), recordStat('evolutions'),
      recordLeagueResult(5, { ...shuffleWin, finish: unpackHighlight({ ...mixed, from: 12 }) })]);
    const saved = await loadLatestProgress();
    expect(saved.highlights).toEqual([{ ...mixed, from: 12, found: ['a3b4', 'c3b4'] }, league]);
    expect(highlightStatus(saved.highlights[0]).done).toBe(true);
    expect(saved.stats.evolutions).toBe(1);
    await Promise.all([resetProgress(), record('a3b4')]);
    expect(await AsyncStorage.getItem('progress:v1')).toBeNull();
  });

  it('keeps only unique mates for each position, even if old data includes bad answers', () => {
    const saved = readHighlights([{ ...mixed, found: [null, {}, 'c4d5', 'd2d3', 'c3b4', 'c3b4'] },
      { ...league, found: 'c4d5' }]);
    expect(saved).toEqual([{ ...mixed, found: ['c3b4'] }, league]);
    expect(highlightStatus(saved[1]).done).toBe(false);
  });

  it('skips completed puzzles, wraps to earlier ones, and stops if only the current puzzle is left', () => {
    const statuses = [false, true, false, true].map(done => ({ done }));
    expect(nextUnfinished(statuses, 0)).toBe(2);
    expect(nextUnfinished(statuses, 2)).toBe(0);
    statuses[0].done = true;
    expect(nextUnfinished(statuses, 2)).toBeUndefined();
    expect(nextUnfinished([{ done: true }], 0)).toBeUndefined();
  });

  it('saves an unassisted practiced finish as a new puzzle without pre-solving it', async () => {
    const practiced = { ...win.finish, moveNumber: 4 };
    const result = { ...win, moves: 4, practiced };
    await recordLeagueResult(5, { ...result, helped: true, stars: 2 });
    await recordLeagueResult(5, { ...result, fromReview: true, stars: 2 });
    await recordLeagueResult(5, { ...result, moves: 5 });
    await recordLeagueResult(5, { ...result, finish: unpackHighlight(mixed) });
    expect((await loadLatestProgress()).highlights).toEqual([]);
    await recordLeagueResult(5, result);
    const saved = await loadLatestProgress();
    expect(saved.highlights).toEqual([{ ...league, practiced: true }]);
    expect(highlightStatus(saved.highlights[0]).found).toBe(0);
    await recordHighlightAnswer(league.position, 'c4d5');
    await recordLeagueResult(5, loss);
    await recordLeagueResult(5, win);
    expect((await loadLatestProgress()).highlights).toEqual([{ ...league, practiced: true, found: ['c4d5'] }]);
    expect(readHighlights([{ ...league, practiced: 'true' }])).toEqual([league]);
  });

  it('keeps saved answers but never credits a different replay or shuffle as the practiced move', async () => {
    const finish = unpackHighlight(mixed);
    const openingOrder = 'NBQKR';
    const result = { ...shuffleWin, finish, openingOrder, moves: 5, practiced: { ...finish, moveNumber: 5 } };
    await recordStageResult(5, 3);
    await recordLeagueResult(5, result);
    await recordHighlightAnswer(mixed.position, 'c3b4');
    await recordLeagueResult(5, result);
    const saved = (await loadLatestProgress()).highlights;
    expect(saved).toEqual([{ ...mixed, practiced: true, openingOrder, setupBest: 5, found: ['c3b4'] }]);
    const alternate = unpackHighlight({ ...mixed, from: 12 });
    expect(saveHighlight(saved, 5, true, alternate, openingOrder)).toEqual([
      { ...mixed, from: 12, openingOrder, found: ['c3b4'] },
    ]);
    expect(saveHighlight(saved, 5, true, finish, 'NRBQK')[0].practiced).toBeUndefined();
    expect(saveHighlight(saved, 4, true, finish, openingOrder)[0].practiced).toBeUndefined();
    await resetProgress();
    expect((await loadLatestProgress()).highlights).toEqual([]);
  });

  it('stores a real comeback and replaces a repeated position with the latest solution', async () => {
    const first = await recordLeagueResult(5, win);
    expect(first.after.highlights).toEqual([]);
    await recordLeagueResult(5, loss);
    await recordLeagueResult(5, { ...win, fromReview: true, stars: 2 });
    expect((await loadLatestProgress()).highlights).toEqual([]);
    await recordLeagueResult(5, win);
    await recordLeagueResult(5, { ...loss, shuffle: true });
    await recordLeagueResult(5, { ...shuffleWin, finish: unpackHighlight(mixed) });
    expect((await loadLatestProgress()).highlights).toEqual([mixed, league]);
    const alternate = { ...mixed, from: 12 };
    await Promise.all([recordLeagueResult(5, loss), recordLeagueResult(5, { ...shuffleWin, finish: unpackHighlight(alternate) }), recordStat('evolutions')]);
    expect((await loadLatestProgress()).highlights).toEqual([alternate, league]);
    await resetProgress();
    expect((await loadLatestProgress()).highlights).toEqual([]);
  });

  it('preserves old progress and discards only malformed, illegal and non-mating scenes', async () => {
    const old = { campaign: { 5: 3 }, practice: { 1: { attempts: 2, hints: 1 } } };
    await AsyncStorage.setItem('progress:v1', JSON.stringify(old));
    expect(await loadProgress()).toMatchObject({ ...old, highlights: [] });
    const highlights = [null, { ...league, stageId: 500 }, { ...league, position: 'x'.repeat(25) },
      { ...mixed, from: -1 }, { ...mixed, to: 5 }, league, { ...league, shuffle: 'true' },
      { ...mixed, position: mixed.position.replace('K', '.') }, { ...mixed, from: 18, to: 13 }, mixed, league];
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...old, highlights }));
    expect(await loadProgress()).toMatchObject({ ...old, highlights: [league, mixed] });
  });

  const sampleScenes = () => Array.from({ length: HIGHLIGHT_LIMIT + 1 }, (_, i) => {
    const before = getPracticePuzzle(i + 1)!.board;
    return { before, move: findMatingMoves(before, 'w', 1)[0] };
  });

  it('preserves pins, shuffle records and puzzle answers when writes overlap or the same win returns', async () => {
    const puzzle = { ...mixed, practiced: true, openingOrder: 'NBQKR', setupBest: 5 };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ highlights: [league, puzzle], campaign: { 5: 3 } }));
    const original = await loadProgress();
    await Promise.all([setHighlightPinned(mixed.position, true), recordHighlightAnswer(mixed.position, 'a3b4'),
      setHighlightPinned(mixed.position, true), setHighlightPinned('missing', true)]);
    const pinned = { ...puzzle, pinned: true, found: ['a3b4'] };
    expect(await loadLatestProgress()).toEqual({ ...original, highlights: [league, pinned] });
    await recordLeagueResult(5, loss);
    await recordLeagueResult(5, { ...shuffleWin, finish: unpackHighlight(mixed), openingOrder: 'NBQKR', moves: 7 });
    expect((await loadProgress()).highlights).toEqual([pinned, league]);
    await resetProgress();
    expect(await setHighlightPinned(mixed.position, true)).toEqual([]);
  });

  it('protects pinned puzzles from eviction until unpinned and reserves room for new wins', async () => {
    const scenes = sampleScenes();
    const items = scenes.slice(1).map(scene => saveHighlight([], 1, false, scene)[0]);
    const oldest = items.slice(-PIN_LIMIT);
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ highlights: items }));
    await Promise.all([...oldest, items[0]].map(item => setHighlightPinned(item.position, true)));
    const saved = (await loadProgress()).highlights;
    expect(saved.filter(item => item.pinned)).toEqual(oldest.map(item => ({ ...item, pinned: true })));
    const updated = saveHighlight(saved, 1, false, scenes[0]);
    expect(updated).toHaveLength(HIGHLIGHT_LIMIT);
    expect(updated.slice(1)).toEqual(saved.filter(item => item !== saved[HIGHLIGHT_LIMIT - PIN_LIMIT - 1]));
    expect(readHighlights(updated)).toEqual(updated);
    const released = await setHighlightPinned(oldest[PIN_LIMIT - 1].position, false);
    expect(saveHighlight(released!, 1, false, scenes[0]).slice(1)).toEqual(saved.slice(0, -1));
    const corrupt = items.map((item, i) => ({ ...item, pinned: i ? true : 'true' }));
    expect(readHighlights(corrupt).filter(item => item.pinned)).toEqual(corrupt.slice(1, PIN_LIMIT + 1));
  });

  it('reports a failed pin without losing the saved puzzle', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ highlights: [league] }));
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('storage full'));
    expect(await setHighlightPinned(league.position, true)).toBeNull();
    expect((await loadProgress()).highlights).toEqual([league]);
  });

  it('caps the newest distinct positions on both write and reload', () => {
    const scenes = sampleScenes();
    const items = scenes.map(scene => saveHighlight([], 1, false, scene)[0]);
    const saved = scenes.reduce<typeof items>((list, scene) => saveHighlight(list, 1, false, scene), []);
    expect(saved).toHaveLength(HIGHLIGHT_LIMIT);
    expect(saved).toEqual(items.slice(1).reverse());
    expect(readHighlights([...items].reverse())).toEqual(saved);
  });
});

describe('rivalry', () => {
  const defeat = { ...loss, shuffle: true, openingOrder: 'NBQKR' };

  it('keeps the original shuffle loss and rewards intact for every practice outcome', async () => {
    await recordStageResult(1, 2);
    const { after: lost } = await recordLeagueResult(1, defeat);
    for (const outcome of ['win', 'draw', 'lose'] as const) {
      const { after } = await recordLeagueResult(1, {
        ...defeat, outcome, fromReview: true, skin: 'fox', moves: 4, openingOrder: 'NRBQK',
      });
      expect(after).toEqual(lost);
    }
    expect(await loadLatestProgress()).toEqual(lost);
    const { after } = await recordLeagueResult(1, { ...shuffleWin, skin: 'fox' });
    expect(after.rivals[1]).toEqual({ wins: 2, draws: 0, losses: 1, last: 'win', shuffle: true, streak: 1 });
    expect(after.shiny[1]).toBe(true);
    expect(after.skinFirstWins.fox).toBe(1);
  });

  it('keeps the latest lost shuffle for each rival across reloads and practice, until the next result', async () => {
    await Promise.all([recordStageResult(1, 3), recordStageResult(2, 2)]);
    await Promise.all([
      recordLeagueResult(1, defeat), recordLeagueResult(2, defeat),
      recordLeagueResult(1, { ...defeat, openingOrder: 'NRBQK' }),
      recordLeagueResult(1, { ...shuffleWin, fromReview: true }),
      recordLeagueResult(1, { ...loss, fromReview: true }),
    ]);
    const saved = await loadLatestProgress();
    expect(saved.rivals[1]).toMatchObject({ lostOrder: 'NRBQK', losses: 2, wins: 1 });
    expect(saved.rivals[2]).toMatchObject({ lostOrder: 'NBQKR', losses: 1, wins: 1 });
    const { after } = await recordLeagueResult(1, shuffleWin);
    expect(after.rivals[1]).not.toHaveProperty('lostOrder');
    expect(after.rivals[2]).toEqual(saved.rivals[2]);
    expect(after.campaign).toEqual(saved.campaign);
    await recordLeagueResult(2, { ...defeat, outcome: 'draw' });
    expect((await loadLatestProgress()).rivals[2]).not.toHaveProperty('lostOrder');
    await recordLeagueResult(2, defeat);
    await recordLeagueResult(2, { ...defeat, shuffle: false });
    expect((await loadLatestProgress()).rivals[2]).not.toHaveProperty('lostOrder');
  });

  it.each(['lose', 'draw'] as const)('restores a recovered %s setup through two wins, then retires it', async outcome => {
    await recordStageResult(1, 3);
    const retry = { ...shuffleWin, openingOrder: defeat.openingOrder, keepCrownSetup: true };
    await recordLeagueResult(1, { ...defeat, outcome });
    await recordLeagueResult(1, retry);
    const first = await loadLatestProgress();
    expect(first.rivals[1]).toMatchObject({ streak: 1, crownOrder: 'NBQKR' });
    await recordLeagueResult(1, { ...defeat, fromReview: true });
    await recordLeagueResult(1, { ...retry, fromReview: true });
    expect(await loadLatestProgress()).toEqual(first);
    await recordLeagueResult(1, retry);
    const second = await loadLatestProgress();
    expect(second.rivals[1]).toMatchObject({ streak: 2, crownOrder: 'NBQKR' });
    await recordLeagueResult(1, retry);
    const third = await loadLatestProgress();
    expect(third.rivals[1]).toMatchObject({ streak: 3, crowned: true });
    expect(third.rivals[1]).not.toHaveProperty('crownOrder');
    expect(third.campaign).toEqual(first.campaign);
  });

  it('drops the crown setup on a different board, a new game, or a broken run', async () => {
    const retry = { ...shuffleWin, openingOrder: defeat.openingOrder, keepCrownSetup: true };
    await recordStageResult(1, 3);
    for (const result of [{ ...retry, openingOrder: 'NRBQK' }, { ...retry, keepCrownSetup: false },
      { ...retry, shuffle: false, stars: 2 }, defeat, { ...defeat, outcome: 'draw' } as const]) {
      await recordLeagueResult(1, defeat);
      await recordLeagueResult(1, retry);
      expect((await loadLatestProgress()).rivals[1].crownOrder).toBe('NBQKR');
      await recordLeagueResult(1, result);
      expect((await loadLatestProgress()).rivals[1]).not.toHaveProperty('crownOrder');
    }
  });

  it('preserves old scores while ignoring an invalid or unrelated crown setup', async () => {
    const win = { wins: 2, draws: 1, losses: 0, last: 'win', streak: 1, shuffle: true };
    for (const record of [win, { ...win, shuffle: false }, { ...win, draws: 0 },
      { ...win, wins: 3, streak: 3, crowned: true }, { ...win, last: 'draw', streak: 0 }]) {
      const crownOrder = record === win ? 'NNNNN' : 'NBQKR';
      await AsyncStorage.setItem('progress:v1', JSON.stringify({ rivals: { 1: { ...record, crownOrder } } }));
      expect((await loadLatestProgress()).rivals[1]).toEqual(record);
    }
  });

  it('keeps only the latest tied setup across reloads and practice until the next real game', async () => {
    await recordStageResult(1, 3);
    const draw = { ...defeat, outcome: 'draw' } as const;
    await recordLeagueResult(1, defeat);
    await recordLeagueResult(1, draw);
    await recordLeagueResult(1, { ...draw, openingOrder: 'NRBQK' });
    await recordLeagueResult(1, { ...defeat, fromReview: true });
    const saved = await loadLatestProgress();
    expect(saved.rivals[1]).toEqual({ wins: 1, losses: 1, draws: 2, last: 'draw', streak: 0,
      shuffle: true, drawnOrder: 'NRBQK' });
    await recordLeagueResult(1, { ...draw, shuffle: false });
    expect((await loadLatestProgress()).rivals[1]).not.toHaveProperty('drawnOrder');
    await recordLeagueResult(1, draw);
    await recordLeagueResult(1, defeat);
    expect((await loadLatestProgress()).rivals[1]).not.toHaveProperty('drawnOrder');
    await recordLeagueResult(1, draw);
    const { after } = await recordLeagueResult(1, shuffleWin);
    expect(after.rivals[1]).not.toHaveProperty('drawnOrder');
    expect(after.campaign).toEqual(saved.campaign);
    expect(after.highlights).toEqual([]);
  });

  it('discards invalid or stale orders without losing legacy scores, crowns or stars', async () => {
    const record = { wins: 3, draws: 0, losses: 1, streak: 0, last: 'lose', shuffle: true, crowned: true };
    for (const lostOrder of [undefined, 'RNBQK', 'RRBQK', {}, null]) {
      await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 3 }, rivals: { 1: { ...record, lostOrder } } }));
      expect(await loadLatestProgress()).toMatchObject({ campaign: { 1: 3 }, rivals: { 1: record } });
      expect((await loadProgress()).rivals[1]).toEqual(record);
    }
    const rivals = { 1: { ...record, shuffle: false, lostOrder: 'NBQKR' },
      2: { ...record, last: 'draw', draws: 1, lostOrder: 'NRBQK', drawnOrder: 'QQQQQ' },
      3: { ...record, drawnOrder: 'NRBQK' },
      4: { ...record, last: 'draw', draws: 1, shuffle: false, drawnOrder: 'NRBQK' } };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 3, 2: 2 }, rivals }));
    const saved = await loadLatestProgress();
    expect(saved.rivals[1]).toEqual({ ...record, shuffle: false });
    expect(saved.rivals[2]).toEqual({ ...record, last: 'draw', draws: 1 });
    expect(saved.rivals[3]).toEqual(record);
    expect(saved.rivals[4]).toEqual({ ...record, last: 'draw', draws: 1, shuffle: false });
    const { after } = await recordLeagueResult(1, { ...defeat, openingOrder: 'QQQQQ' });
    expect(after.rivals[1]).toEqual({ ...record, losses: 2 });
  });

  it('keeps streaks per rival across modes, even after earning a shiny', async () => {
    await Promise.all([recordStageResult(1, 3), recordLeagueResult(2, loss), recordLeagueResult(1, shuffleWin)]);
    const { after } = await recordLeagueResult(1, shuffleWin);
    expect(after.rivals[1]).toEqual({ wins: 3, losses: 0, draws: 0, streak: 3, last: 'win', shuffle: true, crowned: true });
    expect(after.rivals[2]).toMatchObject({ wins: 0, losses: 1, last: 'lose' });
    const draw = await recordLeagueResult(1, { ...shuffleWin, outcome: 'draw' });
    expect(draw.after.rivals[1]).toMatchObject({ draws: 1, streak: 0, last: 'draw', crowned: true });
    const result = await recordStageResult(2, 1);
    expect(result.before.rivals[2].last).toBe('lose');
    expect(result.after.rivals[2]).toMatchObject({ wins: 1, losses: 1, streak: 1 });
  });

  it('awards only on the third real win and persists through a queued loss until reset', async () => {
    const review = { outcome: 'win', stars: 2, shuffle: false, fromReview: true } as const;
    const [, , practice, third, defeat] = await Promise.all([
      recordStageResult(1, 1), recordLeagueResult(1, shuffleWin), recordLeagueResult(1, review),
      recordStageResult(1, 3), recordLeagueResult(1, loss),
    ]);
    expect(practice.after.rivals[1]).toEqual(practice.before.rivals[1]);
    expect(third.before.rivals[1].streak).toBe(2);
    expect(third.before.rivals[1]).not.toHaveProperty('crowned');
    expect(third.after.rivals[1].crowned).toBe(true);
    expect(defeat.after.rivals[1]).toMatchObject({ crowned: true, streak: 0, losses: 1 });
    expect((await loadLatestProgress()).rivals[1]).toEqual(defeat.after.rivals[1]);
    await resetProgress();
    expect((await loadProgress()).rivals).toEqual({});
  });

  it('keeps the original result when replaying from review and permits an improved star score', async () => {
    await recordLeagueResult(1, loss);
    await recordLeagueResult(1, { ...loss, fromReview: true });
    await recordLeagueResult(1, { ...loss, outcome: 'win', stars: 2, fromReview: true });
    expect(await loadProgress()).toMatchObject({ campaign: { 1: 2 }, rivals: { 1: { last: 'lose', losses: 1, wins: 0 } } });
  });

  it('ignores invalid records without losing old stars or inventing wins', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 3 }, rivals: { 1: { wins: -1 }, 2: null }, pieceSkin: 'oops' }));
    expect(await loadProgress()).toMatchObject({ campaign: { 1: 3 }, pieceSkin: 'classic' });
    expect((await loadProgress()).rivals).toEqual({});
  });

  it('keeps the last rematch mode and ends a winning streak on defeat', async () => {
    await recordStageResult(1, 3);
    await recordLeagueResult(1, { ...loss, shuffle: true });
    const { before, after } = await recordLeagueResult(1, shuffleWin);
    expect(before.rivals[1]).toMatchObject({ shuffle: true, last: 'lose', losses: 1, streak: 0 });
    expect(after.rivals[1]).toMatchObject({ last: 'win', wins: 2, streak: 1 });
    expect(after.campaign).toEqual(before.campaign);
  });
});

it('honors older shiny stickers but rejects unknown or uncleared stages', async () => {
  const data = { campaign: { 1: 2, 100: 1 }, shiny: { 2: true, 100: true }, pieceSkin: 'grove' };
  await AsyncStorage.setItem('progress:v1', JSON.stringify(data));
  expect((await loadProgress()).pieceSkin).toBe('classic');
  await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...data, shiny: { 1: true } }));
  expect((await loadProgress()).pieceSkin).toBe('grove');
});

it.each(['dragon', 'fox', 'mech'] as const)('equips %s without changing existing progress or settings', async id => {
  await recordStageResult(1, 3);
  const before = await loadProgress();
  await equipSkin(id);
  expect(await loadProgress()).toEqual({ ...before, pieceSkin: id });
  await equipSkin('classic');
  expect(await loadProgress()).toEqual(before);
});

it('preserves a medal win and the previous outfit when equipping fails, then retries', async () => {
  await equipSkin('fox');
  await recordStageResult(1, 3);
  await recordLeagueResult(1, { ...shuffleWin, skin: 'dragon' });
  const won = await loadLatestProgress();
  expect(won.skinFirstWins).toEqual({ fox: 1, dragon: 1 });
  expect(won.pieceSkin).toBe('fox');
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('storage full'));
  expect(await equipSkin('dragon')).toBe('fox');
  expect(await loadLatestProgress()).toEqual(won);
  expect(await equipSkin('dragon')).toBe('dragon');
  expect(await loadLatestProgress()).toEqual({ ...won, pieceSkin: 'dragon' });
});

it('only equips earned sets and persists, then resets both the skin and the rivalry', async () => {
  await equipSkin('stellar');
  expect(await equipSkin('grove')).toBe('stellar');
  expect((await loadProgress()).pieceSkin).toBe('stellar');
  await Promise.all([recordStageResult(1, 2), recordLeagueResult(1, shuffleWin), equipSkin('grove')]);
  expect((await loadProgress()).pieceSkin).toBe('grove');
  await resetProgress();
  expect(await loadProgress()).toEqual(emptyProgress());
});

describe('first-win medal retries', () => {
  const seed = {
    campaign: { 1: 3, 2: 2, 5: 1 }, shiny: { 1: true }, pieceSkin: 'mech', skinFirstWins: { mech: 1 },
    rivals: { 5: { wins: 2, draws: 0, losses: 0, streak: 2, last: 'win', shuffle: false } },
  };
  const attempt = { ...loss, shuffle: true, skin: 'grove', medalChallenge: true, openingOrder: 'NBQKR' } as const;
  beforeEach(() => AsyncStorage.setItem('progress:v1', JSON.stringify(seed)));

  it.each(['lose', 'draw'] as const)('restores the original rival after a %s changes the recommendation', async outcome => {
    const before = await loadProgress();
    expect(before.medalRetry).toBeUndefined();
    expect(medalChallenge(before, 'grove')?.stage.id).toBe(5);
    await recordLeagueResult(5, { ...attempt, outcome });
    const saved = await loadLatestProgress();
    expect(saved).toMatchObject({ ...seed, rivals: { 5: { last: outcome, streak: 0 } } });
    expect(saved.medalRetry).toEqual({ skin: 'grove', stageId: 5 });
    expect(medalChallenge(saved, 'grove')?.stage.id).toBe(2);
    expect(medalRetryMatch(saved, 4)).toBeNull();
    expect(medalRetryMatch(saved, 5)).toMatchObject({ skin: 'grove', stage: { id: 5 }, order: 'NBQKR', draw: outcome === 'draw' });
    await recordLeagueResult(5, { ...attempt, fromReview: true, outcome: 'win' });
    await recordLeagueResult(2, loss);
    await equipSkin('fox');
    expect(medalRetryMatch(await loadProgress())).toEqual(medalRetryMatch(saved));
    await recordLeagueResult(5, { ...attempt, outcome: 'win' });
    const won = await loadProgress();
    expect(won.medalRetry).toBeUndefined();
    expect(won.skinFirstWins).toEqual({ mech: 1, grove: 5 });
    expect(won.pieceSkin).toBe('fox');
    expect(won.photoStars).toEqual([]);
    await recordLeagueResult(5, attempt);
    expect((await loadProgress()).medalRetry).toBeUndefined();
  });

  it('keeps only the latest challenge and clears it when the same skin wins elsewhere', async () => {
    await recordLeagueResult(5, attempt);
    await recordLeagueResult(2, { ...attempt, skin: 'fox', openingOrder: 'KQRNB' });
    expect(medalRetryMatch(await loadProgress())).toMatchObject({ skin: 'fox', stage: { id: 2 }, order: 'KQRNB' });
    await recordLeagueResult(1, { ...shuffleWin, skin: 'fox' });
    expect((await loadProgress()).medalRetry).toBeUndefined();
  });

  it('never borrows a new setup from another match with the same rival', async () => {
    await recordLeagueResult(5, attempt);
    await recordLeagueResult(5, { ...attempt, medalChallenge: false, openingOrder: 'KQRNB' });
    expect((await loadProgress()).medalRetry).toBeUndefined();
    await recordLeagueResult(5, { ...attempt, shuffle: false });
    expect((await loadProgress()).medalRetry).toBeUndefined();
  });

  it('ignores stale, locked, unearned and malformed saved challenges', async () => {
    const { after } = await recordLeagueResult(5, attempt);
    for (const invalid of [
      { shiny: {} }, { campaign: { 1: 3 } }, { medalRetry: { skin: 'fake', stageId: 5 } },
      { medalRetry: { skin: 'mech', stageId: 5 } }, { medalRetry: { skin: 'grove', stageId: '5' } },
      { rivals: { 5: { ...after.rivals[5], lostOrder: 'NNNNN' } } },
      { rivals: { 5: { ...after.rivals[5], shuffle: false } } },
    ]) {
      await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...after, ...invalid }));
      const loaded = await loadProgress();
      expect(loaded.medalRetry).toBeUndefined();
      expect(loaded.pieceSkin).toBe('mech');
    }
  });
});

describe('medal photo stars', () => {
  const skinFirstWins = { dragon: 1, fox: 2, mech: 1, classic: 2, stellar: 2, grove: 1 };
  const photo = { campaign: { 1: 3, 2: 2 }, shiny: { 1: true }, pieceSkin: 'mech', skinFirstWins };
  const rematch = { ...shuffleWin, skin: 'dragon', medalRematch: true } as const;

  it('starts old photos empty, credits one star per skin and preserves the league and outfit', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify(photo));
    expect((await loadProgress()).photoStars).toEqual([]);
    await recordLeagueResult(2, { ...rematch, skin: 'fox' });
    await recordLeagueResult(1, rematch);
    await recordLeagueResult(1, rematch);
    expect(await loadLatestProgress()).toMatchObject({ ...photo, photoStars: ['dragon', 'fox'] });
    await resetProgress();
    expect((await loadProgress()).photoStars).toEqual([]);
  });

  it('requires all medals first and a real shuffle win over the chosen first opponent', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify(photo));
    await recordLeagueResult(1, { ...rematch, medalRematch: false });
    await recordLeagueResult(2, rematch);
    await recordLeagueResult(1, { ...rematch, fromReview: true });
    await recordLeagueResult(1, { ...rematch, shuffle: false, stars: 3 });
    await recordLeagueResult(1, { ...rematch, outcome: 'draw' });
    await recordLeagueResult(1, { ...rematch, outcome: 'lose' });
    expect((await loadLatestProgress()).photoStars).toEqual([]);
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...photo,
      skinFirstWins: { ...skinFirstWins, grove: undefined }, photoStars: ['fox'] }));
    await recordLeagueResult(1, rematch);
    await recordLeagueResult(1, { ...rematch, skin: 'grove' });
    expect((await loadLatestProgress()).photoStars).toEqual([]);
  });

  it.each(['lose', 'draw'] as const)('reopens the same photo match after a %s and clears it on a win', async outcome => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify(photo));
    await recordLeagueResult(1, { ...rematch, outcome, openingOrder: 'NBQKR' });
    await recordLeagueResult(2, shuffleWin);
    const saved = await loadLatestProgress();
    expect(saved.photoStars).toEqual([]);
    expect(saved.pieceSkin).toBe('mech');
    expect(photoRetryMatch(saved)).toMatchObject({ skin: 'dragon', stage: { id: 1 }, order: 'NBQKR' });
    expect(photoRetryMatch(saved, 0)).toBeNull();
    await recordLeagueResult(1, { ...rematch, fromReview: true });
    expect((await loadProgress()).photoRetry).toBe('dragon');
    await recordLeagueResult(1, rematch);
    const won = await loadProgress();
    expect(won.photoRetry).toBeUndefined();
    expect(won.photoStars).toEqual(['dragon']);
    await recordLeagueResult(1, { ...rematch, outcome, openingOrder: 'NRBQK' });
    expect((await loadProgress()).photoRetry).toBeUndefined();
  });

  it('keeps only the latest photo retry and never borrows a replacement setup from the album', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify(photo));
    const loss = { ...rematch, outcome: 'lose', openingOrder: 'NBQKR' } as const;
    await recordLeagueResult(1, loss);
    await recordLeagueResult(2, { ...loss, skin: 'fox', openingOrder: 'NRBQK' });
    expect(photoRetryMatch(await loadProgress())).toMatchObject({ skin: 'fox', order: 'NRBQK' });
    await recordLeagueResult(2, { ...loss, medalRematch: false });
    expect((await loadProgress()).photoRetry).toBeUndefined();
    await recordLeagueResult(1, { ...loss, openingOrder: 'RNBQK' });
    expect((await loadProgress()).photoRetry).toBeUndefined();
  });

  it('rejects stale or malformed photo retries without touching the underlying saves', async () => {
    const rival = { wins: 1, losses: 1, draws: 0, streak: 0, shuffle: true, last: 'lose', lostOrder: 'NBQKR' };
    for (const invalid of [{ photoRetry: 'unknown' }, { photoRetry: 'fox' }, { photoStars: ['dragon'] },
      { rivals: { 1: { ...rival, lostOrder: 'bad' } } }, { skinFirstWins: { dragon: 1 } }]) {
      const raw = JSON.stringify({ ...photo, rivals: { 1: rival }, photoRetry: 'dragon', ...invalid });
      await AsyncStorage.setItem('progress:v1', raw);
      expect((await loadProgress()).photoRetry).toBeUndefined();
      expect(await AsyncStorage.getItem('progress:v1')).toBe(raw);
    }
  });

  const gold = { ...photo, photoStars: Object.keys(skinFirstWins), bestMoves: { 1: 6 } };
  const timed = { ...rematch, moves: 8, openingOrder: 'NBQKR' };

  it('keeps each completed photo record tied to its first unassisted setup and skin', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify(gold));
    expect((await loadProgress()).photoRecords).toEqual({});
    await recordLeagueResult(1, timed);
    await recordLeagueResult(1, { ...timed, moves: 4, openingOrder: 'NRBQK' });
    await recordLeagueResult(1, { ...timed, moves: 4, helped: true });
    await recordLeagueResult(1, { ...timed, moves: 4, fromReview: true });
    await recordLeagueResult(1, { ...timed, moves: 9 });
    expect((await loadProgress()).photoRecords).toEqual({ dragon: { stage: 1, order: 'NBQKR', best: 8 } });
    await recordLeagueResult(1, { ...timed, skin: 'mech', moves: 5 });
    await recordLeagueResult(1, { ...timed, moves: 7 });
    expect(await loadLatestProgress()).toMatchObject({ ...gold, photoRecords: {
      dragon: { stage: 1, order: 'NBQKR', best: 7 }, mech: { stage: 1, order: 'NBQKR', best: 5 },
    } });
    await resetProgress();
    expect((await loadProgress()).photoRecords).toEqual({});
  });

  it('starts only after the sixth star and excludes other matches, help, draws and bad data', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...gold, photoStars: gold.photoStars.slice(1) }));
    await recordLeagueResult(1, timed);
    expect((await loadProgress()).photoStars).toHaveLength(6);
    await recordLeagueResult(1, { ...timed, medalRematch: false });
    await recordLeagueResult(1, { ...timed, helped: true });
    await recordLeagueResult(1, { ...timed, outcome: 'draw' });
    await recordLeagueResult(1, { ...timed, outcome: 'lose' });
    await recordLeagueResult(1, { ...timed, openingOrder: 'RNBQK' });
    await recordLeagueResult(1, { ...timed, moves: 0 });
    await recordLeagueResult(2, timed);
    expect((await loadProgress()).photoRecords).toEqual({});
  });

  it('ignores damaged records without losing valid records or medals', async () => {
    const ok = { stage: 1, order: 'NBQKR', best: 6 };
    const photoRecords = { dragon: ok, fox: ok, classic: null, missing: ok, grove: { ...ok, best: 2.5 }, mech: { ...ok, order: 'RNBQK' } };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...gold, photoRecords }));
    const saved = await loadProgress();
    expect(saved.photoRecords).toEqual({ dragon: ok });
    expect(saved.skinFirstWins).toEqual(skinFirstWins);
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...photo, photoRecords }));
    expect((await loadProgress()).photoRecords).toEqual({});
  });

  it('discards duplicates and invalid star data without changing the original medals', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...photo, photoStars: ['mech', 'mech', 'bad', null] }));
    expect(await loadProgress()).toMatchObject({ ...photo, photoStars: ['mech'] });
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ ...photo, photoStars: 'fox' }));
    expect(await loadProgress()).toMatchObject({ ...photo, photoStars: [] });
  });
});

describe('skin first wins', () => {
  const win = { outcome: 'win', shuffle: false, stars: 2 } as const;

  it('starts older saves empty and credits a replay even when the star record is higher', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 3 }, pieceSkin: 'fox' }));
    const { before, after } = await recordStageResult(1, 1);
    expect(before.skinFirstWins).toEqual({});
    expect(after.skinFirstWins).toEqual({ fox: 1 });
    expect(after.campaign).toEqual({ 1: 3 });
    expect((await loadProgress()).skinFirstWins).toEqual({ fox: 1 });
  });

  it('keeps the first opponent for each played set across queued wins and equipment changes', async () => {
    const [, first, again, shuffled] = await Promise.all([
      equipSkin('mech'),
      recordLeagueResult(1, { ...win, skin: 'dragon' }),
      recordLeagueResult(2, { ...win, skin: 'dragon' }),
      recordLeagueResult(2, shuffleWin),
    ]);
    expect(first.after.skinFirstWins).toEqual({ dragon: 1 });
    expect(again.after.skinFirstWins).toEqual({ dragon: 1 });
    expect(shuffled.after.skinFirstWins).toEqual({ dragon: 1, mech: 2 });
    expect(shuffled.after.pieceSkin).toBe('mech');
    await equipSkin('grove');
    await recordLeagueResult(2, shuffleWin);
    expect((await loadProgress()).skinFirstWins).toEqual({ dragon: 1, mech: 2, grove: 2 });
    await resetProgress();
    expect((await loadProgress()).skinFirstWins).toEqual({});
  });

  it('skips losses, draws, review wins, unknown sets and sets unlocked only after the match', async () => {
    await recordLeagueResult(1, loss);
    await recordLeagueResult(1, { ...loss, outcome: 'draw' });
    await recordLeagueResult(1, { ...win, fromReview: true });
    await recordLeagueResult(1, { ...win, skin: 'unknown' as never });
    const { after } = await recordLeagueResult(1, { ...shuffleWin, skin: 'grove' });
    expect(after.shiny[1]).toBe(true);
    expect(after.skinFirstWins).toEqual({});
    expect((await loadProgress()).skinFirstWins).toEqual({});
  });

  it('rejects wins without a real opponent or valid clear score', async () => {
    await recordStageResult(100, 3);
    for (const stars of [0, 1.5, 4, NaN]) await recordStageResult(1, stars);
    expect(await loadProgress()).toEqual(emptyProgress());
  });

  it('reads only available sets with a real, cleared opponent', async () => {
    const campaign = { 1: 3, 2: 1, 3: 0, 99: 1 };
    const skinFirstWins = { fox: 1, classic: 2, mech: 3, dragon: '1', stellar: 99, grove: 2, extra: 1 };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign, skinFirstWins }));
    const loaded = await loadProgress();
    expect(loaded.skinFirstWins).toEqual({ fox: 1, classic: 2 });
    expect(loaded.campaign).toEqual(campaign);
  });
});

describe('rival stickers', () => {
  it('upgrades old clears once without altering the stars or achievements', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 1 }, achievements: { first_win: '2026-10-01' } }));
    const [first, second] = await Promise.all([recordLeagueResult(1, shuffleWin), recordLeagueResult(1, shuffleWin)]);
    expect(first.before.shiny).toEqual({});
    expect(first.before.rivals).toEqual({});
    const one = { wins: 1, losses: 0, draws: 0, streak: 1, last: 'win', shuffle: true };
    expect(first.after).toEqual({ ...first.before, shiny: { 1: true }, skinFirstWins: { classic: 1 }, rivals: { 1: one } });
    expect(second.after).toEqual({ ...second.before, rivals: { 1: { ...one, wins: 2, streak: 2 } } });
    await recordStageResult(1, 3);
    expect(await loadProgress()).toMatchObject({ campaign: { 1: 3 }, shiny: { 1: true } });
    await resetProgress();
    expect((await loadProgress()).shiny).toEqual({});
  });

  it('cannot unlock a stage or earn a badge with a shuffle win', async () => {
    await recordLeagueResult(1, shuffleWin);
    expect(await loadProgress()).toEqual(emptyProgress());
  });
});

describe('onboarding', () => {
  it('starts not onboarded and remembers once seen', async () => {
    expect((await loadProgress()).onboarded).toBe(false);
    await recordOnboarded();
    await recordStageResult(1, 2);
    const loaded = await loadProgress();
    expect(loaded.onboarded).toBe(true);
    expect(loaded.campaign).toEqual({ 1: 2 });
  });

  it('shows the welcome again after a reset', async () => {
    await recordOnboarded();
    await resetProgress();
    expect((await loadProgress()).onboarded).toBe(false);
  });
});

describe('tutorial progress', () => {
  it('marks lessons done once', () => {
    const p = applyLessonDone(emptyProgress(), 'king');
    expect(p.tutorial).toEqual({ king: true });
    expect(applyLessonDone(p, 'king')).toBe(p);
  });

  it('loads older saves that have no tutorial field', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 2 } }));
    const loaded = await loadProgress();
    expect(loaded.tutorial).toEqual({});
    expect(loaded.campaign).toEqual({ 1: 2 });
  });
});

describe('campaign progress', () => {
  it('keeps only the best stars per stage', () => {
    let p = applyStageResult(emptyProgress(), 1, 2);
    p = applyStageResult(p, 1, 1);
    p = applyStageResult(p, 2, 3);
    expect(p.campaign).toEqual({ 1: 2, 2: 3 });
    expect(totalStars(p)).toBe(5);
  });
});

describe('fewest moves in a league win', () => {
  const win = { outcome: 'win', shuffle: false, stars: 2, moves: 8 } as const;

  it('does not infer moves from existing stars and keeps the first measured win independently', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign: { 1: 3 }, pieceSkin: 'fox' }));
    expect((await loadProgress()).bestMoves).toEqual({});
    await recordStageResult(2, 2);
    const { before, after } = await recordLeagueResult(1, win);
    expect(before.bestMoves).toEqual({});
    expect(after.bestMoves).toEqual({ 1: 8 });
    expect(await loadProgress()).toMatchObject({ campaign: { 1: 3, 2: 2 }, pieceSkin: 'fox', bestMoves: { 1: 8 } });
  });

  it('compares against the latest saved win per stage, including ties and improvements within one star tier', async () => {
    const [, , faster, three, tie, slower] = await Promise.all([
      recordLeagueResult(1, { ...win, moves: 11 }),
      recordLeagueResult(2, { ...win, moves: 14, stars: 1 }),
      recordLeagueResult(1, win),
      recordLeagueResult(1, { ...win, moves: 7, stars: 3, helped: false }),
      recordLeagueResult(1, { ...win, moves: 7, stars: 3 }),
      recordLeagueResult(1, win),
      equipSkin('mech'),
    ]);
    expect(faster.before.bestMoves).toEqual({ 1: 11, 2: 14 });
    expect(faster.after.bestMoves).toEqual({ 1: 8, 2: 14 });
    expect(three.before.bestMoves).toEqual(faster.after.bestMoves);
    expect(three.after.bestMoves).toEqual({ 1: 7, 2: 14 });
    for (const result of [tie, slower]) expect(result.after.bestMoves).toEqual(result.before.bestMoves);
    const saved = await loadLatestProgress();
    expect(saved.bestMoves).toEqual(three.after.bestMoves);
    expect(saved.campaign).toEqual({ 1: 3, 2: 1 });
    expect(saved.pieceSkin).toBe('mech');
    expect(saved.rivals[1].wins).toBe(5);
    await resetProgress();
    expect((await loadProgress()).bestMoves).toEqual({});
  });

  it('ignores help, review, shuffle, losses and draws even when the move count is shorter', async () => {
    await recordLeagueResult(1, { ...win, moves: 12 });
    await recordLeagueResult(1, { ...win, helped: true });
    await recordLeagueResult(1, { ...win, fromReview: true });
    await recordLeagueResult(1, { ...shuffleWin, moves: 5 });
    await recordLeagueResult(1, { ...loss, moves: 5 });
    await recordLeagueResult(1, { ...loss, outcome: 'draw', moves: 5 });
    expect((await loadProgress()).bestMoves).toEqual({ 1: 12 });
  });

  it('ignores invalid counts and counts inconsistent with the stars won', async () => {
    for (const moves of [0, -1, 2.5, NaN, Infinity]) await recordLeagueResult(1, { ...win, moves, stars: 3 });
    await recordLeagueResult(1, { ...win, moves: 41, stars: 1 });
    await recordLeagueResult(1, { ...win, moves: 7 });
    expect((await loadProgress()).bestMoves).toEqual({});
    await recordLeagueResult(1, { ...win, moves: 40, stars: 1 });
    expect((await loadProgress()).bestMoves).toEqual({ 1: 40 });
  });

  it('keeps only valid saved counts for known cleared stages without changing their stars', async () => {
    const campaign = { 1: 2, 2: 3, 3: 1, 4: 3, 5: 3, 6: 2, 7: 2, 8: 0, 9: 3, 99: 1 };
    const bestMoves = { 1: 8, 2: '7', 3: 41, 4: -1, 5: 0, 6: 7, 7: 17, 8: 39, 9: 4.5, 10: 23, 99: 40 };
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ campaign, bestMoves }));
    const loaded = await loadProgress();
    expect(loaded.bestMoves).toEqual({ 1: 8, 7: 17 });
    expect(loaded.campaign).toEqual(campaign);
  });
});

describe('daily streak', () => {
  it('grows on consecutive days and restarts after a gap', () => {
    let p = applyDailySolve(emptyProgress(), '2026-10-01', 1);
    p = applyDailySolve(p, '2026-10-02', 3);
    expect(p.daily.streak).toBe(2);
    p = applyDailySolve(p, '2026-10-04', 1);
    expect(p.daily.streak).toBe(1);
    expect(p.daily.bestStreak).toBe(2);
    expect(p.daily.records['2026-10-02']).toEqual({ solved: true, attempts: 3, hints: 0 });
  });

  it('records how many hints were used', () => {
    const p = applyDailySolve(emptyProgress(), '2026-10-01', 2, 1);
    expect(p.daily.records['2026-10-01']).toEqual({ solved: true, attempts: 2, hints: 1 });
  });

  it('counts the same day only once', () => {
    const once = applyDailySolve(emptyProgress(), '2026-10-01', 2);
    expect(applyDailySolve(once, '2026-10-01', 1)).toBe(once);
  });

  it('crosses month and year boundaries', () => {
    let p = applyDailySolve(emptyProgress(), '2026-12-31', 1);
    p = applyDailySolve(p, '2027-01-01', 1);
    expect(p.daily.streak).toBe(2);
  });

  it('shows a broken streak as 0 until the next solve', () => {
    const p = applyDailySolve(applyDailySolve(emptyProgress(), '2026-10-01', 1), '2026-10-02', 1);
    expect(currentStreak(p, '2026-10-02')).toBe(2);
    expect(currentStreak(p, '2026-10-03')).toBe(2);
    expect(currentStreak(p, '2026-10-04')).toBe(0);
  });
});

describe('progress storage', () => {
  const pending = { dateKey: '2026-10-01', moves: [], attempts: 2, hints: 1, hintActive: false };

  it('keeps the retry on immediate exit, without awarding a solve or dropping other progress', async () => {
    const writes = [recordStageResult(1, 3), saveDailyCheckpoint(pending)];
    const saved = await loadLatestProgress();
    await Promise.all(writes);
    expect(saved.daily).toEqual({ ...emptyProgress().daily, pending });
    expect(saved.campaign).toEqual({ 1: 3 });
    await resetProgress();
    expect((await loadLatestProgress()).daily.pending).toBeUndefined();
  });

  it('replaces the checkpoint with the first result and ignores delayed saves', async () => {
    await saveDailyCheckpoint(pending);
    await recordDailySolve(pending.dateKey, 2, 1);
    await saveDailyCheckpoint(pending);
    const { daily } = await loadLatestProgress();
    expect(daily.pending).toBeUndefined();
    expect(daily.records[pending.dateKey]).toEqual({ solved: true, attempts: 2, hints: 1 });
    expect(daily.streak).toBe(1);
  });

  it('persists, reloads and resets', async () => {
    await recordLessonDone('rook');
    await recordStageResult(1, 3);
    await recordDailySolve('2026-10-01', 2);
    const loaded = await loadProgress();
    expect(loaded.tutorial).toEqual({ rook: true });
    expect(loaded.campaign).toEqual({ 1: 3 });
    expect(loaded.daily.streak).toBe(1);

    await resetProgress();
    expect(await loadProgress()).toEqual(emptyProgress());
  });

  it('survives broken stored data', async () => {
    await AsyncStorage.setItem('progress:v1', '{oops');
    expect(await loadProgress()).toEqual(emptyProgress());
  });
});

describe('achievements', () => {
  it('unlocks once, stamped with the date, when the condition is first met', () => {
    const first = applyAchievements(applyStageResult(emptyProgress(), 1, 3), '2026-10-11');
    expect(first.earned).toEqual(expect.arrayContaining(['first_win', 'perfect']));
    expect(first.next.achievements.first_win).toBe('2026-10-11');
    expect(applyAchievements(first.next, '2026-10-12').earned).toEqual([]);
  });

  it('counts stats for wins, evolutions and two-player games', async () => {
    await recordStat('evolutions');
    const saved = await recordStat('pvpGames');
    expect(saved.stats).toMatchObject({ evolutions: 1, pvpGames: 1, wins: 0 });
    expect(Object.keys(saved.achievements)).toEqual(expect.arrayContaining(['first_evolution', 'pvp_game']));
  });

  it('fills in old saves without stats or achievements', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, campaign: { 1: 1 } }));
    const loaded = await loadProgress();
    expect(loaded.stats).toEqual({ wins: 0, hardWins: 0, evolutions: 0, pvpGames: 0 });
    expect(loaded.achievements).toEqual({});
    await backfillAchievements();
    expect((await loadProgress()).achievements.first_win).toBeDefined();
  });
});

describe('concurrent saves', () => {
  it('keeps both writes when a stat and a stage result land together', async () => {
    await Promise.all([recordStat('evolutions'), recordStageResult(3, 2), recordStat('wins')]);
    const saved = await loadProgress();
    expect(saved.campaign[3]).toBe(2);
    expect(saved.stats).toMatchObject({ evolutions: 1, wins: 1 });
  });
});

describe('reset while saving', () => {
  it('stays reset even if a save was already queued', async () => {
    await recordStageResult(1, 3);
    const pending = recordStat('wins');
    await resetProgress();
    await pending;
    expect((await loadProgress()).campaign).toEqual({});
  });
});

describe('capsule rank', () => {
  it('starts every player at the same rating', async () => {
    await AsyncStorage.setItem('progress:v1', JSON.stringify({ onboarded: true }));
    const saved = await loadProgress();
    expect(saved.ranked.rating).toBe(800);
    expect(saved.ranked.season).toBeNull();
  });

  it('records a win, the record and the peak', () => {
    const { next, before, after } = applyRankedResult(emptyProgress(), { opponent: 800, outcome: 'win', season: '2026-11' });
    expect([before, after]).toEqual([800, 820]);
    expect(next.ranked).toMatchObject({ rating: 820, games: 1, wins: 1, losses: 0, peak: 820, season: '2026-11', seasonPeak: 820 });
  });

  it('uses the same committed rank and game count for the next preview and result', async () => {
    const { progress } = await recordRankedResult(800, 'win');
    expect(progress).toEqual(await loadLatestProgress());
    const { rating, games } = progress.ranked;
    expect([rating, games]).toEqual([820, 1]);
    const { opponent, winRating } = rankedPreview(rating, games, 0.9);
    const result = await recordRankedResult(opponent.rating, 'win');
    expect(result).toMatchObject({ before: rating, after: winRating, progress: { ranked: { games: 2, wins: 2 } } });
  });

  it('remembers a checkmate across loads and eases the next pairing after losing the rematch', async () => {
    await recordRankedResult(800, 'loss');
    const first = (await loadLatestProgress()).ranked;
    expect(first.lastDefeat).toEqual({ opponent: 800, repeated: false });
    const rematch = rankedPreview(first.rating, first.games, 0.99, first.lastDefeat);
    expect(rematch.revenge).toBe(true);
    await recordRankedResult(rematch.opponent.rating, 'loss');
    const second = (await loadLatestProgress()).ranked;
    expect(second).toMatchObject({ games: 2, losses: 2, lastDefeat: { opponent: 800, repeated: true } });
    const next = rankedPreview(second.rating, second.games, 0.99, second.lastDefeat);
    expect(next.opponent.rating).toBe(700);
    await recordRankedResult(next.opponent.rating, 'loss');
    expect((await loadLatestProgress()).ranked.lastDefeat).toEqual({ opponent: 700, repeated: false });
  });

  it('clears the rematch on a win, draw, resignation or new season and keeps normal scoring', () => {
    const season = '2026-11';
    const lost = applyRankedResult(emptyProgress(), { season, opponent: 800, outcome: 'loss' }).next;
    const plain = { ...lost, ranked: { ...lost.ranked, lastDefeat: undefined } };
    for (const outcome of ['win', 'draw', 'loss'] as const) {
      const data = { season, opponent: 800, outcome, resigned: outcome === 'loss' };
      const { next } = applyRankedResult(lost, data);
      expect(next.ranked.lastDefeat).toBeUndefined();
      expect(next.ranked).toEqual(applyRankedResult(plain, data).next.ranked);
    }
    const nextSeason = applySeason(lost.ranked, '2026-12');
    expect(nextSeason.lastDefeat).toBeUndefined();
    expect(nextSeason.losses).toBe(1);
    expect(applyRankedResult(lost, { season: '2026-12', opponent: 800, outcome: 'loss' }).next.ranked.lastDefeat?.repeated).toBe(false);
  });

  it('keeps legacy ratings and ignores invalid saved opponents', async () => {
    const ranked = { rating: 966, games: 18, losses: 8, wins: 10, season: '2026-11' };
    for (const lastDefeat of [undefined, null, { opponent: 899, repeated: true }, { opponent: 900, repeated: 'yes' }]) {
      await AsyncStorage.setItem('progress:v1', JSON.stringify({ ranked: { ...ranked, lastDefeat } }));
      const saved = await loadProgress();
      expect(saved.ranked).toMatchObject(ranked);
      expect(saved.ranked.lastDefeat).toBeUndefined();
    }
  });

  it('never drops below the floor', () => {
    const low = { ...emptyProgress(), ranked: { ...emptyProgress().ranked, rating: 105, games: 30 } };
    expect(applyRankedResult(low, { opponent: 105, outcome: 'loss', season: '2026-11' }).after).toBe(100);
  });

  it('starts a new season by remembering the old one and pulling the rating back', () => {
    const ranked = { ...emptyProgress().ranked, rating: 1300, peak: 1350, season: '2026-11', seasonPeak: 1350 };
    expect(applySeason(ranked, '2026-11')).toBe(ranked);
    const next = applySeason(ranked, '2026-12');
    expect(next).toMatchObject({ rating: 1050, season: '2026-12', seasonPeak: 1050, peak: 1350, pastSeasons: { '2026-11': 1350 } });
    const preview = rankedPreview(next.rating, next.games, 0.5);
    expect(preview.shuffle).toBe(false);
    const win = applyRankedResult({ ...emptyProgress(), ranked }, { opponent: preview.opponent.rating, outcome: 'win', season: '2026-12' });
    expect(win.after).toBe(preview.winRating);
  });
});

describe('rank achievements', () => {
  it('celebrates the first ranked win and the gold and master tiers', () => {
    const win = applyRankedResult(emptyProgress(), { opponent: 800, outcome: 'win', season: '2026-11' }).next;
    expect(applyAchievements(win, '2026-11-02').earned).toEqual(['ranked_win']);
    const gold = { ...win, ranked: { ...win.ranked, peak: 1100 } };
    expect(applyAchievements(gold, '2026-11-02').earned).toEqual(['ranked_win', 'tier_gold']);
    const master = { ...win, ranked: { ...win.ranked, peak: 1720 } };
    expect(applyAchievements(master, '2026-11-02').earned).toEqual(['ranked_win', 'tier_gold', 'tier_master']);
  });
});
