import { ACHIEVEMENTS } from '../../achievements/list';
import { applyAchievements, applyDailySolve, emptyProgress } from '../../storage/progress';
import { dictionaries } from '../../i18n';
import { BOARD_THEMES, boardThemeById, isThemeUnlocked, streakReward, themeUnlockedBy } from '../boardThemes';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

describe('board themes', () => {
  it('starts with the capsule board open and ties every other board to a real achievement', () => {
    expect(BOARD_THEMES[0]).toMatchObject({ id: 'capsule', unlock: null });
    const ids = new Set(ACHIEVEMENTS.map(a => a.id));
    expect(BOARD_THEMES.slice(1).every(t => t.unlock && ids.has(t.unlock))).toBe(true);
    expect(new Set(BOARD_THEMES.map(t => t.unlock)).size).toBe(BOARD_THEMES.length);
  });

  it('unlocks a board once its achievement is earned', () => {
    const forest = boardThemeById('forest');
    expect(isThemeUnlocked(forest, {})).toBe(false);
    expect(isThemeUnlocked(forest, { first_win: '2026-10-11' })).toBe(true);
    expect(themeUnlockedBy('first_win')?.id).toBe('forest');
  });

  it('falls back to the capsule board for unknown ids', () => {
    expect(boardThemeById('nope').id).toBe('capsule');
  });

  it('awards both boards once, keeps them after a gap and shows the next locked reward', () => {
    let progress = emptyProgress();
    for (let day = 1; day <= 7; day++) {
      const date = '2026-10-0' + day;
      const before = progress.achievements;
      progress = applyAchievements(applyDailySolve(progress, date, 2, 1), date).next;
      const reward = streakReward(progress.achievements, before);
      expect(reward.earned?.theme.id).toBe(day === 3 ? 'candy' : day === 7 ? 'aurora' : undefined);
      expect(reward.next?.theme.id).toBe(day < 3 ? 'candy' : day < 7 ? 'aurora' : undefined);
    }
    const after = applyDailySolve(progress, '2026-10-11', 1);
    expect(after.daily.streak).toBe(1);
    expect(isThemeUnlocked(boardThemeById('aurora'), after.achievements)).toBe(true);
    expect(streakReward(after.achievements).earned).toBeUndefined();
    for (const strings of Object.values(dictionaries)) expect(strings.themes.names.aurora).toBeTruthy();
  });
});
