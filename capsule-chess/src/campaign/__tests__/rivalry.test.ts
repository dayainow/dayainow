import { crownChance, goldCollection, hasCrown, nextRecord, readRivals, rematchLine, rivalLine, scoreLine, victoryCollection } from '../rivalry';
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
