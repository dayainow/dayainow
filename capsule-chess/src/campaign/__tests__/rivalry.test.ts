import {
  canContinueCrownSetup, capsuleStickers, crownChance, crownProgress, followupCrownRun, goldCollection, goldGoalText, hasCrown, levelRematch, nextCrownRun, nextRecord,
  readRivals, rematchLine, rivalLine, scoreLine, victoryCollection,
} from '../rivalry';
import { dictionaries } from '../../i18n';
import { ko } from '../../i18n/ko';
import { getStage } from '../stages';

const first = nextRecord(undefined, 'win', false);
const second = nextRecord(first, 'win', true);

describe('rival greetings', () => {
  it.each(Object.entries(dictionaries))('%s has distinct first, win and loss lines for every rival', (_, s) => {
    const loss = nextRecord(first, 'lose', true);
    const greetings = s.league.opponents.flatMap((_, i) => {
      const lines = [rivalLine(s, i), rivalLine(s, i, first), rivalLine(s, i, loss)];
      expect(lines).toEqual([s.stickers.taunts[i], s.rivalry.afterWin[i], s.rivalry.afterLoss[i]]);
      expect(rivalLine(s, i, nextRecord(loss, 'win', true))).toBe(lines[1]);
      return lines;
    });
    expect(greetings.every(line => line?.trim())).toBe(true);
    expect(new Set(greetings).size).toBe(s.league.opponents.length * 3);
  });

  it('keeps draws, crowns and win streaks ahead of personal greetings', () => {
    expect(rivalLine(ko, 3, nextRecord(first, 'draw', true))).toBe(ko.rivalry.tiebreak);
    expect(rivalLine(ko, 3, second)).toBe(ko.rivalry.crownPoint);
    expect(rivalLine(ko, 3, nextRecord(second, 'win', false))).toBe(ko.rivalry.stopStreak(3));
  });
});

describe('level rematches', () => {
  it.each(Object.entries(dictionaries))('%s invites a decider in the rival’s style and ignores draws in the score', (_, s) => {
    const before = nextRecord(nextRecord(nextRecord(first, 'lose', false), 'draw', true), 'lose', false);
    const after = nextRecord(before, 'win', false);
    const lines = [2, 3, 4].map(id => {
      const stage = getStage(id)!;
      const offer = levelRematch(s, stage, before, after, 3)!;
      expect(offer.label).toContain('2 : 2');
      expect(offer.line).toBe(s.rivalry.levelLines[stage.ai.style]);
      return offer.line;
    });
    expect(new Set(lines).size).toBe(3);
  });

  it('requires a real three-star comeback that brings the scores level', () => {
    const stage = getStage(4)!;
    const lost = nextRecord(undefined, 'lose', false);
    const won = nextRecord(lost, 'win', false);
    expect(levelRematch(ko, stage, lost, won, 3)?.label).toBe(ko.rivalry.levelMatch(1));
    expect(levelRematch(ko, stage, lost, won, 2)).toBeNull();
    expect(levelRematch(ko, stage, undefined, first, 3)).toBeNull();
    expect(levelRematch(ko, stage, lost, lost, 3)).toBeNull();
    expect(levelRematch(ko, stage, lost, nextRecord(lost, 'win', true), 3)).toBeNull();
    expect(levelRematch(ko, stage, won, nextRecord(won, 'win', false), 3)).toBeNull();
    const behind = nextRecord(lost, 'lose', false);
    expect(levelRematch(ko, stage, behind, nextRecord(behind, 'win', false), 3)).toBeNull();
    const drawn = nextRecord(lost, 'draw', false);
    expect(levelRematch(ko, stage, drawn, nextRecord(drawn, 'win', false), 3)).toBeNull();
  });
});

describe('pinned rival goals', () => {
  it('counts ordinary and shuffle wins together and stops offering an earned crown', () => {
    expect(rematchLine(ko)).toBeNull();
    expect(rematchLine(ko, first)).toBe(ko.rivalry.crownRun(2));
    expect(rematchLine(ko, second)).toBe(ko.rivalry.crownPoint);
    const third = nextRecord(second, 'win', false);
    expect(rematchLine(ko, third)).toBe(scoreLine(ko, third));
    const lost = nextRecord(third, 'lose', true, 'NBQKR');
    expect(rematchLine(ko, lost)).toBe(ko.rivalry.revenge + ' · ' + scoreLine(ko, lost));
    const repeated = nextRecord(nextRecord(lost, 'win', false), 'win', true);
    expect(rematchLine(ko, repeated)).toBe(scoreLine(ko, repeated));
  });

  it('resets the unearned crown challenge after a loss or a draw', () => {
    const loss = nextRecord(second, 'lose', false);
    const draw = nextRecord(second, 'draw', true);
    expect(rematchLine(ko, loss)).toContain(ko.rivalry.revenge);
    expect(rematchLine(ko, draw)).toBe(ko.rivalry.tiebreak);
    for (const result of [loss, draw]) {
      expect(rematchLine(ko, nextRecord(result, 'win', false))).toBe(ko.rivalry.crownRun(2));
    }
  });
});

describe('shuffle album crown run', () => {
  const campaign = { 1: 1, 2: 2, 3: 3, 4: 2, 5: 1, 6: 1 };

  it('follows the closest crown across capsules without requiring gold, inside the edition', () => {
    const start = { campaign, shiny: { 6: true }, rivals: { 1: first, 6: second } };
    const demo = nextCrownRun(start, 5)!;
    const full = nextCrownRun(start, 20)!;
    expect(demo).toEqual({ stage: getStage(1), goal: 'streak' });
    expect(full).toEqual({ stage: getStage(6), goal: 'crown' });
    expect(goldGoalText(ko, demo, start)).toBe(ko.rivalry.crownRun(2));
    expect(goldGoalText(ko, full, start)).toBe(ko.rivalry.crownPoint);
  });

  it('breaks ties by missing shiny sticker, then stage, and updates after a win', () => {
    const start = { campaign, shiny: { 1: true }, rivals: { 1: second, 2: second, 3: second } };
    const pick = nextCrownRun(start, 5)!;
    expect(pick.stage.id).toBe(2);
    expect(goldGoalText(ko, pick, start)).toBe(ko.rivalry.crownAndShiny);
    expect(nextCrownRun({ ...start, rivals: { ...start.rivals, 2: nextRecord(second, 'win', true) } }, 5)?.stage.id).toBe(3);
  });

  it('skips broken runs, old saves without records, uncleared stages and permanent crowns', () => {
    const crowned = nextRecord(second, 'win', true);
    const recovered = nextRecord(nextRecord(crowned, 'lose', false), 'win', true);
    const rivals = { 1: nextRecord(first, 'draw', true), 2: nextRecord(second, 'lose', false),
      3: crowned, 4: recovered, 7: second };
    expect(nextCrownRun({ campaign, shiny: {}, rivals }, 20)).toBeNull();
  });

  it('finishes the current pair of wins even when another opponent offers two rewards', () => {
    const before = { campaign, shiny: {}, rivals: { 1: first, 2: second } };
    const after = { campaign, shiny: { 1: true }, rivals: { 1: second, 2: second } };
    expect(nextCrownRun(after, 5)?.stage.id).toBe(2);
    expect(followupCrownRun({ before, after }, getStage(1)!, 5)).toEqual({ stage: getStage(1), goal: 'crown' });
  });

  it('passes a new crown on to the closest available run, but only on the winning game', () => {
    const before = { campaign, shiny: { 1: true }, rivals: { 1: second, 2: first, 6: second } };
    const third = nextRecord(second, 'win', true);
    const after = { ...before, rivals: { ...before.rivals, 1: third } };
    const stage = getStage(1)!;
    expect(followupCrownRun({ before, after }, stage, 5)).toEqual({ stage: getStage(2), goal: 'streak' });
    expect(followupCrownRun({ before, after }, stage, 20)).toEqual({ stage: getStage(6), goal: 'crown' });
    expect(followupCrownRun({ before, after: { ...after, rivals: { 1: third } } }, stage, 20)).toBeNull();
    const fourth = { ...after, rivals: { ...after.rivals, 1: nextRecord(third, 'win', true) } };
    expect(followupCrownRun({ before: after, after: fourth }, stage, 20)).toBeNull();
  });

  it('does not offer a follow-up after a broken run or a regular game', () => {
    const before = { campaign, shiny: {}, rivals: { 1: second, 2: first } };
    for (const result of [nextRecord(second, 'draw', true), nextRecord(second, 'lose', true), nextRecord(second, 'win', false)]) {
      const after = { ...before, rivals: { ...before.rivals, 1: result } };
      expect(followupCrownRun({ before, after }, getStage(1)!, 5)).toBeNull();
    }
  });
});

describe('capsule sticker rewards before a gold badge', () => {
  const crown = nextRecord(second, 'win', false);
  const progress = { campaign: { 1: 3, 6: 3, 7: 1 }, shiny: { 1: true, 7: true, 8: true },
    rivals: { 1: crown, 6: crown, 7: second, 8: crown } };

  it('counts only earned stickers in the selected capsule and leaves gold rewards locked', () => {
    expect(capsuleStickers(progress, 2).map(item => [item.stage.id, item.shiny, item.crowned])).toEqual([
      [6, false, true], [7, true, false], [8, false, false], [9, false, false], [10, false, false],
    ]);
    expect(capsuleStickers(progress, 2, 5)).toEqual([]);
    expect(goldCollection(progress, 2, 20)).toBeNull();
  });

  it('retains the crown on a shiny upgrade even after a broken streak', () => {
    const rematch = nextRecord(nextRecord(crown, 'lose', true), 'win', true);
    const after = { ...progress, shiny: { ...progress.shiny, 6: true }, rivals: { ...progress.rivals, 6: rematch } };
    expect(capsuleStickers(after, 2)[0]).toMatchObject({ shiny: true, crowned: true });
    expect(capsuleStickers(progress, 2)[0]).toMatchObject({ shiny: false, crowned: true });
  });
});

describe('gold badge rematches', () => {
  const campaign = { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 };
  const shiny = { 1: true, 2: true, 3: true, 4: true, 5: true };
  const crowned = nextRecord(second, 'win', true);
  const past = nextRecord(crowned, 'lose', false);

  it('only offers a completed gold capsule entirely inside the edition', () => {
    const mixed = { campaign: { ...campaign, 6: 3, 7: 3, 8: 3, 9: 3, 10: 3 }, shiny: {}, rivals: { 2: second } };
    expect(goldCollection({ ...mixed, campaign: { ...campaign, 5: 2 } }, 1, 5)).toBeNull();
    expect(goldCollection(mixed, 2, 5)).toBeNull();
    expect(goldCollection(mixed, 2, 9)).toBeNull();
    expect(goldCollection(mixed, 2, 10)?.next).toEqual({ stage: getStage(6), goal: 'shiny' });
    expect(goldCollection(mixed, 0, 20)).toBeNull();
  });

  it('prefers a double reward over a crown alone, then the earlier stage', () => {
    const rivals = { 2: second, 3: second, 5: second };
    expect(goldCollection({ campaign, rivals, shiny: { 2: true } }, 1, 5)?.next)
      .toEqual({ stage: getStage(3), goal: 'crown' });
    expect(goldCollection({ campaign, rivals, shiny: { ...shiny, 1: false } }, 1, 5)?.next)
      .toEqual({ stage: getStage(2), goal: 'crown' });
  });

  it('offers a missing sticker even if the rival already has a permanent crown', () => {
    const again = nextRecord(nextRecord(past, 'win', true), 'win', true);
    expect(goldCollection({ campaign, shiny: { 1: true }, rivals: { 1: first, 2: again } }, 1, 5)?.next)
      .toEqual({ stage: getStage(2), goal: 'shiny' });
  });

  it('uses the longest unfinished streak once all stickers shine, including older saves', () => {
    expect(goldCollection({ campaign, shiny, rivals: {} }, 1, 5)?.next).toEqual({ stage: getStage(1), goal: 'streak' });
    const rivals = { 1: crowned, 3: past, 4: first, 5: first };
    expect(goldCollection({ campaign, shiny, rivals }, 1, 5)?.next).toEqual({ stage: getStage(4), goal: 'streak' });
  });

  it('stops when every sticker shines and all five crowns are earned', () => {
    const rivals = { 1: past, 2: crowned, 3: crowned, 4: past, 5: { ...first, wins: 3, streak: 3 }, 6: second };
    expect(goldCollection({ campaign, shiny, rivals }, 1, 20)?.next).toBeNull();
  });

  it('updates the five stickers and the next opponent together after a double reward', () => {
    const start = { campaign, shiny: { ...shiny, 2: false, 4: false, 6: true },
      rivals: { 1: second, 2: second, 3: past, 4: crowned, 5: crowned, 6: second } };
    const before = goldCollection(start, 1, 20);
    expect(before?.next?.stage.id).toBe(2);
    const won = { ...start, shiny: { ...start.shiny, 2: true }, rivals: { ...start.rivals, 2: crowned } };
    const after = goldCollection(won, 1, 20);
    expect(after?.stickers.map(({ stage, shiny, crowned }) => [stage.id, shiny, crowned])).toEqual([
      [1, true, false], [2, true, true], [3, true, true], [4, false, true], [5, true, true],
    ]);
    expect(after?.next).toEqual({ stage: getStage(1), goal: 'crown' });
    expect(goldCollection({ ...won, rivals: { ...won.rivals, 1: crowned } }, 1, 20)?.next)
      .toEqual({ stage: getStage(4), goal: 'shiny' });
  });

  it('keeps the same rival until the final crown and leaves the completed album visible', () => {
    const collect = (record: typeof first) => goldCollection({ campaign, shiny,
      rivals: { 1: past, 2: record, 3: crowned, 4: crowned, 5: crowned } }, 1, 5);
    expect(collect(first)?.next).toEqual({ stage: getStage(2), goal: 'streak' });
    expect(collect(second)?.next).toEqual({ stage: getStage(2), goal: 'crown' });
    expect(collect(crowned)?.next).toBeNull();
    expect(collect(crowned)?.stickers.filter(item => item.shiny && item.crowned)).toHaveLength(5);
  });

  const rivals = { 1: past, 2: second, 3: crowned, 4: crowned, 5: crowned };
  const after = { campaign, shiny, rivals: { ...rivals, 2: crowned } };
  const missingSticker = { ...shiny, 2: false };

  it.each([
    ['last shiny', { ...after, shiny: missingSticker }, true],
    ['last crown in a shuffle', { ...after, rivals }, true],
    ['last crown in the league', { ...after, rivals }, false],
    ['both rewards at once', { campaign, shiny: missingSticker, rivals }, true],
    ['gold badge after the other rewards', { ...after, campaign: { ...campaign, 2: 2 } }, false],
  ] as const)('opens a keepsake for the %s', (_, before, shuffle) => {
    const result = victoryCollection({ before, after }, 1, 5, shuffle);
    expect(result).toMatchObject({ justCompleted: true, next: null });
    expect(result?.stickers.map(item => item.stage.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it('keeps earlier wins, repeats and out-of-edition capsules out of the celebration', () => {
    const partial = { ...after, rivals };
    const win = { before: { ...partial, shiny: missingSticker }, after: partial };
    expect(victoryCollection(win, 1, 5, true)).toMatchObject({ justCompleted: false, next: { goal: 'crown' } });
    expect(victoryCollection(win, 1, 5, false)).toBeNull();
    const repeat = { before: after, after: { ...after, rivals: { ...after.rivals, 2: nextRecord(crowned, 'win', true) } } };
    expect(victoryCollection(repeat, 1, 5, true)).toMatchObject({ justCompleted: false, next: null });
    expect(victoryCollection(repeat, 1, 5, false)).toBeNull();
    expect(victoryCollection({ before: partial, after }, 1, 4, true)).toBeNull();
  });
});

describe('rival crowns', () => {
  it.each(['lose', 'draw'] as const)('keeps the recovered %s setup until a third win only when selected', outcome => {
    const order = 'NBQKR';
    const broken = nextRecord(second, outcome, true, order);
    const recovered = nextRecord(broken, 'win', true);
    const pair = nextRecord(recovered, 'win', true);
    const crowned = nextRecord(pair, 'win', true);
    expect(canContinueCrownSetup(broken, recovered, order)).toBe(true);
    expect(canContinueCrownSetup(broken, recovered, 'NRBQK')).toBe(false);
    expect(canContinueCrownSetup(recovered, pair, order)).toBe(false);
    expect(canContinueCrownSetup(recovered, pair, order, 'NRBQK')).toBe(false);
    expect(canContinueCrownSetup(recovered, pair, order, order)).toBe(true);
    expect(canContinueCrownSetup(pair, crowned, order, order)).toBe(false);
    const later = nextRecord(crowned, outcome, true, order);
    expect(canContinueCrownSetup(later, nextRecord(later, 'win', true), order)).toBe(false);
  });

  it('does not infer a comeback board from missing, regular or unfinished games', () => {
    const legacy = nextRecord(first, 'lose', true);
    const loss = nextRecord(first, 'lose', true, 'NBQKR');
    const recovered = nextRecord(loss, 'win', true);
    expect(canContinueCrownSetup(undefined, recovered, 'NBQKR')).toBe(false);
    expect(canContinueCrownSetup(legacy, recovered, 'NBQKR')).toBe(false);
    expect(canContinueCrownSetup(loss, nextRecord(loss, 'win', false), 'NBQKR')).toBe(false);
    expect(canContinueCrownSetup(loss, loss, 'NBQKR')).toBe(false);
  });

  it('shows only an unfinished streak across regular and shuffle games', () => {
    const third = nextRecord(second, 'win', false);
    const restart = nextRecord(nextRecord(third, 'lose', true), 'win', false);
    expect([undefined, first, second, third, restart, nextRecord(restart, 'win', true)].map(crownProgress))
      .toEqual([0, 1, 2, 0, 0, 0]);
  });

  it('offers one last win only at two straight wins, then keeps the crown after a new streak starts', () => {
    expect(crownChance()).toBe(false);
    expect(crownChance(first)).toBe(false);
    expect(crownChance(second)).toBe(true);
    expect(second).not.toHaveProperty('crowned');
    const third = nextRecord(second, 'win', false);
    expect(third).toMatchObject({ streak: 3, crowned: true });
    expect(crownChance(third)).toBe(false);
    const lost = nextRecord(third, 'lose', true);
    const again = nextRecord(nextRecord(lost, 'win', false), 'win', false);
    expect(readRivals({ 1: again })[1]).toMatchObject({ wins: 5, streak: 2, crowned: true });
    expect(crownChance(again)).toBe(false);
  });

  it.each(['draw', 'lose'] as const)('requires a new streak after a %s at two wins', outcome => {
    const broken = nextRecord(second, outcome, true);
    const comeback = nextRecord(broken, 'win', false);
    expect(crownProgress(broken)).toBe(0);
    expect(crownProgress(comeback)).toBe(1);
    expect(comeback).toMatchObject({ wins: 3, streak: 1 });
    expect(hasCrown(comeback)).toBe(false);
    expect(crownChance(comeback)).toBe(false);
  });

  it('recognizes active streaks in older saves without inferring a past streak from wins alone', () => {
    const active = Object.freeze({ ...first, wins: 4, streak: 4 });
    const interrupted = { ...first, wins: 5, losses: 2 };
    const saved = readRivals({ 1: active, 2: interrupted });
    expect(saved[1]).toEqual({ ...active, crowned: true });
    expect(saved[2]).toEqual(interrupted);
    expect(nextRecord(active, 'draw', true).crowned).toBe(true);
  });

  it('drops malformed or impossible crown flags while retaining valid scores', () => {
    const past = { ...second, wins: 6, draws: 2 };
    const impossible = { ...second, wins: 3, losses: 1 };
    expect(readRivals({
      1: { ...past, crowned: 'true' },
      2: { ...second, crowned: true },
      3: { ...impossible, crowned: true },
      4: { ...past, crowned: false },
    })).toEqual({ 1: past, 2: second, 3: impossible, 4: past });
  });
});
