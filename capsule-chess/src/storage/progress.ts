import AsyncStorage from '@react-native-async-storage/async-storage';
import { emitAchievements } from '../achievements/events';
import { type AchievementId, newlyEarned } from '../achievements/list';
import { earnedBadges } from '../campaign/league';
import { MIN_RATING, type RankedOutcome, START_RATING, ratingChange, seasonKey, softReset } from '../game/ranked';
import { previousDateKey, toDateKey } from '../utils/date';

export type DailyRecord = {
  solved: boolean;
  attempts: number; // 성공까지 시도한 횟수 (성공한 시도 포함)
  hints?: number; // 사용한 힌트 수
};

export type Progress = {
  onboarded: boolean; // 첫 실행 환영 안내를 봤는지
  guideDone: boolean; // 첫 배틀 손가락 가이드를 끝냈는지
  tutorial: Record<string, boolean>; // 레슨 id -> 완료 여부
  campaign: Record<string, number>; // 단계 id -> 최고 별 개수 (1~3)
  daily: {
    streak: number; // 마지막으로 푼 날까지의 연속 일수
    bestStreak: number;
    lastSolved: string | null; // 'YYYY-MM-DD'
    records: Record<string, DailyRecord>;
  };
  practice: Record<string, PracticeRecord>; // 퍼즐 도장 번호 -> 처음 풀었을 때 기록
  stats: Stats; // 업적 판정용 누적 기록
  achievements: Record<string, string>; // 업적 id -> 달성한 날 'YYYY-MM-DD'
  ranked: RankedRecord; // 캡슐 랭크
};

export type RankedRecord = {
  rating: number;
  games: number;
  wins: number;
  losses: number;
  draws: number;
  peak: number; // 지금까지 최고 점수 (업적 판정)
  season: string | null; // 마지막으로 둔 시즌 'YYYY-MM'
  seasonPeak: number; // 그 시즌 최고 점수
  pastSeasons: Record<string, number>; // 지난 시즌 -> 그 시즌 최고 점수
};

const emptyRanked = (): RankedRecord => ({
  rating: START_RATING,
  games: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  peak: START_RATING,
  season: null,
  seasonPeak: START_RATING,
  pastSeasons: {},
});

export type PracticeRecord = { attempts: number; hints: number };

export type Stats = {
  wins: number; // 자유 대전에서 AI에게 이긴 횟수
  hardWins: number; // 그중 어려움 난이도
  evolutions: number; // 내 폰이 퀸으로 진화한 횟수
  pvpGames: number; // 2인 대전을 끝까지 둔 횟수
};

const emptyStats = (): Stats => ({ wins: 0, hardWins: 0, evolutions: 0, pvpGames: 0 });

const STORAGE_KEY = 'progress:v1';

export const emptyProgress = (): Progress => ({
  onboarded: false,
  guideDone: false,
  tutorial: {},
  campaign: {},
  daily: { streak: 0, bestStreak: 0, lastSolved: null, records: {} },
  practice: {},
  stats: emptyStats(),
  achievements: {},
  ranked: emptyRanked(),
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export const loadProgress = async (): Promise<Progress> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const saved = JSON.parse(raw);
    const empty = emptyProgress();
    return {
      onboarded: saved?.onboarded === true,
      guideDone: saved?.guideDone === true,
      tutorial: isObject(saved?.tutorial) ? (saved.tutorial as Record<string, boolean>) : empty.tutorial,
      campaign: isObject(saved?.campaign) ? (saved.campaign as Record<string, number>) : empty.campaign,
      daily: isObject(saved?.daily) ? { ...empty.daily, ...(saved.daily as object) } : empty.daily,
      practice: isObject(saved?.practice) ? (saved.practice as Record<string, PracticeRecord>) : empty.practice,
      stats: isObject(saved?.stats) ? { ...empty.stats, ...(saved.stats as object) } : empty.stats,
      achievements: isObject(saved?.achievements) ? (saved.achievements as Record<string, string>) : empty.achievements,
      ranked: isObject(saved?.ranked)
        ? {
            ...empty.ranked,
            ...(saved.ranked as object),
            pastSeasons: isObject(saved.ranked.pastSeasons) ? (saved.ranked.pastSeasons as Record<string, number>) : {},
          }
        : empty.ranked,
    };
  } catch {
    return emptyProgress();
  }
};

// 읽고-고치고-저장하는 작업을 한 줄로 세워 차례로 처리 (진화와 승리가 동시에 저장돼도 서로 덮어쓰지 않게)
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
};

// 새로 만족한 업적을 오늘 날짜로 기록 (순수 함수)
export const applyAchievements = (progress: Progress, today: string): { next: Progress; earned: AchievementId[] } => {
  const earned = newlyEarned(progress);
  if (!earned.length) return { next: progress, earned };
  const achievements = { ...progress.achievements };
  earned.forEach(id => (achievements[id] = today));
  return { next: { ...progress, achievements }, earned };
};

// 저장하면서 새 업적이 있으면 알림
const saveWithAchievements = async (progress: Progress): Promise<Progress> => {
  const { next, earned } = applyAchievements(progress, toDateKey(new Date()));
  await saveProgress(next);
  emitAchievements(earned);
  return next;
};

// 업데이트 전부터 이미 만족한 업적은 알림 없이 조용히 채움 (앱 시작 시 한 번)
export const backfillAchievements = (): Promise<void> =>
  serial(async () => {
    const { next, earned } = applyAchievements(await loadProgress(), toDateKey(new Date()));
    if (earned.length) await saveProgress(next);
  });

export const applyStat = (progress: Progress, key: keyof Stats): Progress => ({
  ...progress,
  stats: { ...progress.stats, [key]: progress.stats[key] + 1 },
});

export const recordStat = (key: keyof Stats): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyStat(await loadProgress(), key)));

const saveProgress = async (progress: Progress): Promise<void> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 저장 실패는 게임 진행에 영향 없음
  }
};

// 다른 저장이 처리 중이어도 그 뒤에 지워서, 예전 기록이 다시 저장되지 않게
export const resetProgress = (): Promise<void> =>
  serial(async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // 무시
    }
  });

export const applyLessonDone = (progress: Progress, lessonId: string): Progress =>
  progress.tutorial[lessonId] ? progress : { ...progress, tutorial: { ...progress.tutorial, [lessonId]: true } };

// 최고 기록만 남김
export const applyStageResult = (progress: Progress, stageId: number, stars: number): Progress =>
  stars > (progress.campaign[stageId] ?? 0)
    ? { ...progress, campaign: { ...progress.campaign, [stageId]: stars } }
    : progress;

// 어제 풀었으면 연속 +1, 아니면 1부터. 같은 날 두 번 풀어도 한 번만 인정
export const applyDailySolve = (progress: Progress, dateKey: string, attempts: number, hints = 0): Progress => {
  if (progress.daily.records[dateKey]?.solved) return progress;
  const streak = progress.daily.lastSolved === previousDateKey(dateKey) ? progress.daily.streak + 1 : 1;
  return {
    ...progress,
    daily: {
      streak,
      bestStreak: Math.max(progress.daily.bestStreak, streak),
      lastSolved: dateKey,
      records: { ...progress.daily.records, [dateKey]: { solved: true, attempts, hints } },
    },
  };
};

// 오늘 기준으로 아직 끊기지 않은 연속 기록 (어제나 오늘 풀었어야 유지)
export const currentStreak = (progress: Progress, todayKey: string): number =>
  progress.daily.lastSolved === todayKey || progress.daily.lastSolved === previousDateKey(todayKey)
    ? progress.daily.streak
    : 0;

export const totalStars = (progress: Progress): number =>
  Object.values(progress.campaign).reduce((sum, stars) => sum + stars, 0);

export const recordOnboarded = (): Promise<Progress> =>
  serial(async () => {
    const next = { ...(await loadProgress()), onboarded: true };
    await saveProgress(next);
    return next;
  });

// 처음 푼 기록만 남김 (다시 풀어도 그대로)
export const applyPracticeSolve = (progress: Progress, number: number, attempts: number, hints: number): Progress =>
  progress.practice[number] ? progress : { ...progress, practice: { ...progress.practice, [number]: { attempts, hints } } };

export const recordPracticeSolve = (number: number, attempts: number, hints: number): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyPracticeSolve(await loadProgress(), number, attempts, hints)));

export const recordGuideDone = (): Promise<Progress> =>
  serial(async () => {
    const next = { ...(await loadProgress()), guideDone: true };
    await saveProgress(next);
    return next;
  });

export const recordLessonDone = (lessonId: string): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyLessonDone(await loadProgress(), lessonId)));

export const recordStageResult = (stageId: number, stars: number): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyStageResult(await loadProgress(), stageId, stars)));

export const recordDailySolve = (dateKey: string, attempts: number, hints = 0): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyDailySolve(await loadProgress(), dateKey, attempts, hints)));

// 시즌이 바뀌었으면 지난 시즌 최고 점수를 기록해 두고 점수를 시작 점수 쪽으로 절반 되돌림 (순수 함수)
export const applySeason = (ranked: RankedRecord, key: string): RankedRecord => {
  if (ranked.season === key) return ranked;
  if (ranked.season === null) return { ...ranked, season: key, seasonPeak: ranked.rating };
  const rating = softReset(ranked.rating);
  return { ...ranked, season: key, rating, seasonPeak: rating, pastSeasons: { ...ranked.pastSeasons, [ranked.season]: ranked.seasonPeak } };
};

// 랭크전 한 판의 결과 반영 (순수 함수). before/after는 결과 창에 보여 줄 점수
export const applyRankedResult = (
  progress: Progress,
  { opponent, outcome, season }: { opponent: number; outcome: RankedOutcome; season: string }
): { next: Progress; before: number; after: number } => {
  const ranked = applySeason(progress.ranked, season);
  const before = ranked.rating;
  const after = Math.max(MIN_RATING, before + ratingChange(before, opponent, outcome, ranked.games));
  return {
    before,
    after,
    next: {
      ...progress,
      ranked: {
        ...ranked,
        rating: after,
        games: ranked.games + 1,
        wins: ranked.wins + (outcome === 'win' ? 1 : 0),
        losses: ranked.losses + (outcome === 'loss' ? 1 : 0),
        draws: ranked.draws + (outcome === 'draw' ? 1 : 0),
        peak: Math.max(ranked.peak, after),
        seasonPeak: Math.max(ranked.seasonPeak, after),
      },
    },
  };
};

export const recordRankedResult = (opponent: number, outcome: RankedOutcome): Promise<{ before: number; after: number }> =>
  serial(async () => {
    const { next, before, after } = applyRankedResult(await loadProgress(), { opponent, outcome, season: seasonKey(new Date()) });
    await saveWithAchievements(next);
    return { before, after };
  });

// 캡슐 랭크는 리그 캡슐 1을 깨면 열림 (한 번이라도 뒀으면 계속 열림)
export const isRankedUnlocked = (progress: Progress): boolean => earnedBadges(progress.campaign).length > 0 || progress.ranked.games > 0;
