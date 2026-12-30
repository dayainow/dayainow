import {
  CAPSULES, STARS_PER_CAPSULE, capsuleStars, earnedBadges, hasGoldBadge, lastStarStage,
  newBadge, newGoldBadge, opponentFor, stageInCapsule,
} from '../league';
import { STAGES, getStage } from '../stages';
import { powerOf } from '../../game/material';
import { INITIAL_BOARD } from '../../engine/chessEngine';
import { josa } from '../../i18n/josa';

const clearCapsule = (id: number, campaign: Record<string, number> = {}) => {
  STAGES.filter(s => s.world === id).forEach(s => (campaign[s.id] = 1));
  return campaign;
};

describe('capsule league', () => {
  it('has one badge per capsule and a master at every fifth stage', () => {
    expect(CAPSULES).toHaveLength(Math.max(...STAGES.map(s => s.world)));
    expect(STAGES.filter(s => opponentFor(s).isMaster).map(s => s.id)).toEqual([5, 10, 15, 20]);
    expect(STAGES.filter(s => opponentFor(s).isMaster).every(s => opponentFor(s).avatar === 'bK')).toBe(true);
    expect(stageInCapsule(getStage(7)!)).toBe(2);
  });

  it('awards a badge only when all five stages of a capsule are cleared', () => {
    const almost = clearCapsule(1);
    delete almost[5];
    expect(earnedBadges(almost)).toEqual([]);
    expect(newBadge(almost, { ...almost, 5: 2 })).toBe(1);
    expect(newBadge(clearCapsule(1), { ...clearCapsule(1), 5: 3 })).toBeNull();
    expect(earnedBadges(clearCapsule(2, clearCapsule(1)))).toEqual([1, 2]);
  });
});

describe('gold badges', () => {
  const complete = { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 };

  it('recognizes old stars without awarding another badge on replay', () => {
    expect(STARS_PER_CAPSULE).toBe(15);
    expect(capsuleStars(complete, 1)).toBe(15);
    expect(hasGoldBadge(complete, 1)).toBe(true);
    expect(newGoldBadge(complete, { ...complete })).toBeNull();
    expect(newGoldBadge(complete, { ...complete, 6: 3 })).toBeNull();
    expect(earnedBadges(complete)).toEqual([1]);
  });

  it('can earn gold on the first clear of the last stage', () => {
    const before = { 1: 3, 2: 3, 3: 3, 4: 3 };
    expect(newBadge(before, complete)).toBe(1);
    expect(newGoldBadge(before, complete)).toBe(1);
  });

  it('upgrades only the capsule that went from 14 to 15 stars', () => {
    const before = { ...complete, 6: 3, 7: 2, 8: 3, 9: 3, 10: 3, 11: 3 };
    const after = { ...before, 7: 3 };
    expect(capsuleStars(before, 2)).toBe(14);
    expect(hasGoldBadge(before, 2)).toBe(false);
    expect(newGoldBadge(before, after)).toBe(2);
    expect(newBadge(before, after)).toBeNull();
    expect(earnedBadges(after)).toEqual([1, 2]);
  });

  it('finds the last star in each capsule from the stars alone', () => {
    const campaign = { ...complete, 5: 2, 6: 3, 7: 2, 8: 3, 9: 3, 10: 3 };
    expect(lastStarStage(campaign, 1)).toBe(getStage(5));
    expect(lastStarStage(campaign, 2)).toBe(getStage(7));
  });

  it('does not suggest a last star for 13 or 15 stars or an invalid capsule', () => {
    expect(lastStarStage({ ...complete, 1: 2, 4: 2 }, 1)).toBeUndefined();
    expect(lastStarStage({ ...complete, 6: 2 }, 1)).toBeUndefined();
    expect(lastStarStage({ ...complete, 1: 2 }, 5)).toBeUndefined();
  });

  it('ignores invalid stars, unknown stage keys and invalid capsule IDs', () => {
    const invalid = { 1: 4, 2: -1, 3: 1.5, 4: NaN, 5: Infinity, 6: 1, 7: 2, 8: 3, '09': 3, 21: 3 };
    expect(capsuleStars(invalid, 1)).toBe(0);
    expect(capsuleStars(invalid, 2)).toBe(6);
    expect(capsuleStars(invalid, 5)).toBe(0);
    expect(hasGoldBadge(complete, 0)).toBe(false);
    expect(newGoldBadge({}, { ...complete, 1: 4, 2: 2 })).toBeNull();
  });
});

describe('powerOf', () => {
  it('counts every piece except the king', () => {
    expect(powerOf(INITIAL_BOARD, 'w')).toBe(5 + 3 + 3 + 9 + 5);
    expect(powerOf(INITIAL_BOARD, 'b')).toBe(25);
  });
});

describe('josa', () => {
  it('picks the particle by the final consonant', () => {
    expect(josa('나이트', '을', '를')).toBe('를');
    expect(josa('폰', '을', '를')).toBe('을');
    expect(josa('새싹 배지', '을', '를')).toBe('를');
  });
});
