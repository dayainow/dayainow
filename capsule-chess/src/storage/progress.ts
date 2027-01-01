import AsyncStorage from '@react-native-async-storage/async-storage';
import { emitAchievements } from '../achievements/events';
import { type AchievementId, newlyEarned } from '../achievements/list';
import { earnedBadges } from '../campaign/league';
import { type LeagueOutcome, type RivalRecord, nextRecord, readRivals } from '../campaign/rivalry';
import { SKINS, type MedalRetry, type PieceSkin, availableSkin, hasMedalPhoto, medalRetryMatch, photoRetryMatch } from '../campaign/skins';
import { STAGES, getStage, starsFor, validMoves } from '../campaign/stages';
import { isShuffleOrder } from '../engine/shuffle';
import type { DailyCheckpoint } from '../game/puzzleCheckpoint';
import { type PracticedMove, matchedPractice } from '../game/review';
import { type PracticeRecord, hasPracticeStar } from '../puzzles/practice';
import { PIN_LIMIT, type Finish, type Highlight, addHighlightAnswer, readHighlights, saveHighlight, saveShuffleBest, shuffleBest } from '../puzzles/highlights';
import { MIN_RATING, type RankedDefeat, type RankedOutcome, START_RATING, ratingChange, readRankedDefeat, seasonKey, softReset } from '../game/ranked';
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
  bestMoves: Record<string, number>; // 단계 id -> 도움 없이 일반전에서 이긴 최소 블루 수
  shiny: Record<string, boolean>; // 일반 스티커는 campaign에서 판정. 셔플 승급만 따로 저장
  rivals: Record<string, RivalRecord>;
  highlights: Highlight[];
  pieceSkin: PieceSkin;
  skinFirstWins: Partial<Record<PieceSkin, number>>; // 스킨별 첫 리그 승리 상대의 단계
  photoRecords: Partial<Record<PieceSkin, { stage: number; order: string; best: number }>>;
  medalRetry?: MedalRetry; // 마지막으로 놓친 스킨 첫 승 도전
  photoRetry?: PieceSkin; // 마지막 금별 도전이 패배나 무승부로 끝난 스킨
  photoStars: PieceSkin[]; // 메달을 모두 모은 뒤 첫 승 상대와 재대결해 이긴 스킨
  daily: {
    streak: number; // 마지막으로 푼 날까지의 연속 일수
    bestStreak: number;
    lastSolved: string | null; // 'YYYY-MM-DD'
    records: Record<string, DailyRecord>;
    pending?: DailyCheckpoint;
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
  lastDefeat?: RankedDefeat; // 직전 판에서 체크메이트한 상대. 같은 시즌의 다음 판에만 사용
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

export { type PracticeRecord, hasPracticeStar };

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
  bestMoves: {},
  shiny: {},
  rivals: {},
  highlights: [],
  pieceSkin: 'classic',
  skinFirstWins: {},
  photoStars: [],
  photoRecords: {},
  daily: { streak: 0, bestStreak: 0, lastSolved: null, records: {} },
  practice: {},
  stats: emptyStats(),
  achievements: {},
  ranked: emptyRanked(),
});

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const validStars = (stars: number) => Number.isInteger(stars) && stars >= 1 && stars <= 3;

function readBestMoves(saved: unknown, campaign: Progress['campaign']) {
  const best: Progress['bestMoves'] = {};
  if (!isObject(saved)) return best;
  for (const stage of STAGES) {
    const moves = saved[stage.id];
    // 기록 기능이 생기기 전에 이미 더 많은 별을 땄을 수 있다.
    const stars = campaign[stage.id];
    if (validMoves(moves) && validStars(stars) && starsFor(stage, moves) <= stars) best[stage.id] = moves;
  }
  return best;
}

function readSkinFirstWins(saved: unknown, progress: Pick<Progress, 'campaign' | 'shiny'>) {
  const wins: Progress['skinFirstWins'] = {};
  if (!isObject(saved)) return wins;
  for (const skin of SKINS) {
    const stage = saved[skin];
    if (typeof stage === 'number' && getStage(stage) && validStars(progress.campaign[stage]) &&
        availableSkin(skin, progress) === skin) wins[skin] = stage;
  }
  return wins;
}

function readPhotoRecords(saved: unknown, wins: Progress['skinFirstWins'], stars: PieceSkin[]) {
  const records: Progress['photoRecords'] = {};
  if (stars.length !== SKINS.length || !isObject(saved)) return records;
  for (const skin of SKINS) {
    const record = saved[skin];
    const stage = wins[skin];
    if (stage && isObject(record) && record.stage === stage && isShuffleOrder(record.order) && validMoves(record.best)) {
      records[skin] = { stage, order: record.order, best: record.best };
    }
  }
  return records;
}

export const loadProgress = async (): Promise<Progress> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyProgress();
    const saved = JSON.parse(raw);
    const empty = emptyProgress();
    const campaign = isObject(saved?.campaign) ? saved.campaign as Record<string, number> : empty.campaign;
    const shiny = isObject(saved?.shiny) ? saved.shiny as Record<string, boolean> : empty.shiny;
    const skinFirstWins = readSkinFirstWins(saved?.skinFirstWins, { campaign, shiny });
    const photoStars = Array.isArray(saved?.photoStars) && hasMedalPhoto({ campaign, shiny, skinFirstWins })
      ? SKINS.filter(id => saved.photoStars.includes(id)) : [];
    const rivals = isObject(saved?.rivals) ? readRivals(saved.rivals) : {};
    const medal = medalRetryMatch({ campaign, shiny, skinFirstWins, rivals, medalRetry: saved?.medalRetry });
    const retry = photoRetryMatch({ campaign, shiny, skinFirstWins, photoStars, rivals, photoRetry: saved?.photoRetry });
    return {
      onboarded: saved?.onboarded === true,
      guideDone: saved?.guideDone === true,
      tutorial: isObject(saved?.tutorial) ? (saved.tutorial as Record<string, boolean>) : empty.tutorial,
      campaign,
      bestMoves: readBestMoves(saved?.bestMoves, campaign),
      shiny,
      rivals,
      medalRetry: medal ? { skin: medal.skin, stageId: medal.stage.id } : undefined,
      photoRetry: retry?.skin,
      photoRecords: readPhotoRecords(saved?.photoRecords, skinFirstWins, photoStars),
      highlights: readHighlights(saved?.highlights),
      pieceSkin: availableSkin(saved?.pieceSkin, { campaign, shiny }),
      skinFirstWins,
      photoStars,
      daily: isObject(saved?.daily) ? {
        ...empty.daily, ...saved.daily,
        records: isObject(saved.daily.records) ? saved.daily.records as Record<string, DailyRecord> : {},
      } : empty.daily,
      practice: isObject(saved?.practice) ? (saved.practice as Record<string, PracticeRecord>) : empty.practice,
      stats: isObject(saved?.stats) ? { ...empty.stats, ...(saved.stats as object) } : empty.stats,
      achievements: isObject(saved?.achievements) ? (saved.achievements as Record<string, string>) : empty.achievements,
      ranked: isObject(saved?.ranked)
        ? {
            ...empty.ranked,
            ...(saved.ranked as object),
            lastDefeat: readRankedDefeat(saved.ranked.lastDefeat),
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

const saveProgress = async (progress: Progress): Promise<boolean> => {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    return true;
  } catch {
    // 저장 실패는 게임 진행에 영향 없음
    return false;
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

export function applyPracticeSolve(progress: Progress, number: number, attempts: number, hints: number): Progress {
  const first = progress.practice[number];
  const result = { attempts, hints };
  if (first && (hasPracticeStar(first) || !hasPracticeStar(result))) return progress;
  const record: PracticeRecord = first ? { ...first, replayStar: true } : result;
  return { ...progress, practice: { ...progress.practice, [number]: record } };
}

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

export const equipSkin = (pieceSkin: PieceSkin) =>
  serial(async () => {
    const progress = await loadProgress();
    if (availableSkin(pieceSkin, progress) !== pieceSkin) return progress.pieceSkin;
    const saved = await saveProgress({ ...progress, pieceSkin });
    return saved ? pieceSkin : progress.pieceSkin;
  });

type LeagueResult = {
  outcome: LeagueOutcome; shuffle: boolean; stars: number; fromReview?: boolean; skin?: PieceSkin;
  medalRematch?: boolean; medalChallenge?: boolean; keepCrownSetup?: boolean;
  moves?: number; helped?: boolean; openingOrder?: string;
  finish?: Finish | null;
  practiced?: PracticedMove;
};

// 별, 스티커, 전적, 스킨 첫 승을 함께 저장한다. 복기로 이어 둔 판은 별만 갱신한다.
export const recordLeagueResult = (stageId: number, { outcome, shuffle, stars, fromReview, skin, medalRematch, medalChallenge,
  keepCrownSetup, moves, helped, openingOrder, finish, practiced }: LeagueResult) =>
  serial(async () => {
    const before = await loadProgress();
    const stage = getStage(stageId);
    if (!stage || (shuffle && (!validStars(before.campaign[stageId]) || fromReview)) ||
        (outcome === 'win' && (shuffle ? stars !== 0 : !validStars(stars)))) {
      return { before, after: before };
    }
    const played = skin === undefined ? before.pieceSkin : skin;
    const missingMedal = availableSkin(played, before) === played && !before.skinFirstWins[played];
    const firstWin = outcome === 'win' && missingMedal;
    let medalRetry = before.medalRetry;
    if (medalChallenge && shuffle && missingMedal && outcome !== 'win' && isShuffleOrder(openingOrder)) {
      medalRetry = { skin: played, stageId };
    } else if (medalRetry?.stageId === stageId || (firstWin && medalRetry?.skin === played)) {
      medalRetry = undefined;
    }
    const photoAttempt = medalRematch && shuffle && before.skinFirstWins[played] === stageId
      && !before.photoStars.includes(played) && hasMedalPhoto(before);
    // 같은 상대의 전적이 바뀌면 이전 스킨에 새 배치를 잘못 연결하지 않는다.
    const previousRetry = before.photoRetry && before.skinFirstWins[before.photoRetry] !== stageId ? before.photoRetry : undefined;
    const photoRetry = photoAttempt && outcome !== 'win' && isShuffleOrder(openingOrder) ? played : previousRetry;
    // 금별 완성 뒤 각 스킨으로 도움 없이 처음 이긴 배치를 고정한다. 다른 배치의 수는 비교하지 않는다.
    let photoRecords = before.photoRecords;
    if (medalRematch && shuffle && outcome === 'win' && !helped && validMoves(moves) && isShuffleOrder(openingOrder)
      && before.photoStars.length === SKINS.length && before.skinFirstWins[played] === stageId) {
      const previous = photoRecords[played];
      if (!previous || (previous.order === openingOrder && moves < previous.best)) {
        photoRecords = { ...photoRecords, [played]: { stage: stageId, order: openingOrder, best: moves } };
      }
    }
    let highlights = before.highlights;
    if (!fromReview && outcome === 'win') {
      const repeated = validMoves(moves) && !!matchedPractice(practiced, finish ?? null, moves, !!helped);
      if (finish && (repeated || before.rivals[stageId]?.last === 'lose')) {
        highlights = saveHighlight(highlights, stageId, shuffle, finish, openingOrder, repeated);
      }
      if (shuffle && isShuffleOrder(openingOrder)) {
        const previous = shuffleBest(before.highlights, stageId, openingOrder);
        const best = !helped && validMoves(moves) && moves < (previous ?? Infinity) ? moves : previous;
        if (best !== undefined) highlights = saveShuffleBest(highlights, stageId, openingOrder, best);
      }
    }
    const match = fromReview ? before : {
      ...before,
      highlights,
      skinFirstWins: firstWin ? { ...before.skinFirstWins, [played]: stageId } : before.skinFirstWins,
      medalRetry,
      photoRetry,
      photoRecords,
      photoStars: photoAttempt && outcome === 'win' ? SKINS.filter(id => id === played || before.photoStars.includes(id)) : before.photoStars,
      rivals: { ...before.rivals, [stageId]: nextRecord(before.rivals[stageId], outcome, shuffle, openingOrder, keepCrownSetup) },
    };
    if (outcome === 'win' && !shuffle) {
      const cleared = applyStageResult(match, stageId, stars);
      const faster = !fromReview && !helped && validMoves(moves) && starsFor(stage, moves) === stars
        && moves < (before.bestMoves[stageId] ?? Infinity);
      const after = await saveWithAchievements(faster
        ? { ...cleared, bestMoves: { ...before.bestMoves, [stageId]: moves } }
        : cleared);
      return { before, after };
    }
    const after = outcome === 'win' ? { ...match, shiny: { ...match.shiny, [stageId]: true } } : match;
    if (after !== before) await saveProgress(after);
    return { before, after };
  });

// 수를 두자마자 나가도 마지막 쓰기가 끝난 뒤에 홈과 퍼즐에서 같은 기록을 읽는다.
export const loadLatestProgress = () => serial(loadProgress);

export const setHighlightPinned = (position: string, pinned: boolean) =>
  serial(async () => {
    const progress = await loadProgress();
    const { highlights } = progress;
    const item = highlights.find(entry => entry.position === position);
    if (!item || !!item.pinned === pinned) return highlights;
    if (pinned && highlights.filter(entry => entry.pinned).length >= PIN_LIMIT) return highlights;
    if (pinned) item.pinned = true;
    else delete item.pinned;
    return await saveProgress(progress) ? highlights : null;
  });

// 화면에 남은 목록 대신 최신 저장본에 정답 한 수만 합친다. 초기화하거나 밀려난 판은 되살리지 않는다.
export const recordHighlightAnswer = (position: string, key: string) =>
  serial(async () => {
    const progress = await loadProgress();
    const item = progress.highlights.find(entry => entry.position === position);
    if (!item) return;
    const next = addHighlightAnswer(item, key);
    if (next === item) return;
    await saveProgress({ ...progress, highlights: progress.highlights.map(entry => entry === item ? next : entry) });
  });

export const saveDailyCheckpoint = (pending: DailyCheckpoint): Promise<void> =>
  serial(async () => {
    const progress = await loadProgress();
    if (progress.daily.records[pending.dateKey]?.solved) return;
    await saveProgress({ ...progress, daily: { ...progress.daily, pending } });
  });

export const recordDailySolve = (dateKey: string, attempts: number, hints = 0): Promise<Progress> =>
  serial(async () => saveWithAchievements(applyDailySolve(await loadProgress(), dateKey, attempts, hints)));

// 시즌이 바뀌었으면 지난 시즌 최고 점수를 기록해 두고 점수를 시작 점수 쪽으로 절반 되돌림 (순수 함수)
export const applySeason = (ranked: RankedRecord, key: string): RankedRecord => {
  if (ranked.season === key) return ranked;
  if (ranked.season === null) return { ...ranked, season: key, seasonPeak: ranked.rating, lastDefeat: undefined };
  const rating = softReset(ranked.rating);
  return { ...ranked, season: key, rating, seasonPeak: rating, lastDefeat: undefined, pastSeasons: { ...ranked.pastSeasons, [ranked.season]: ranked.seasonPeak } };
};

// 랭크전 한 판의 결과 반영 (순수 함수). before/after는 결과 창에 보여 줄 점수
export const applyRankedResult = (
  progress: Progress,
  { opponent, outcome, season, resigned }: { opponent: number; outcome: RankedOutcome; season: string; resigned?: boolean }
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
        lastDefeat: outcome === 'loss' && !resigned ? { opponent, repeated: ranked.lastDefeat?.opponent === opponent } : undefined,
        draws: ranked.draws + (outcome === 'draw' ? 1 : 0),
        peak: Math.max(ranked.peak, after),
        seasonPeak: Math.max(ranked.seasonPeak, after),
      },
    },
  };
};

export const recordRankedResult = (opponent: number, outcome: RankedOutcome, { resigned = false } = {}) =>
  serial(async () => {
    const { next, before, after } = applyRankedResult(await loadProgress(), { opponent, outcome, season: seasonKey(new Date()), resigned });
    const progress = await saveWithAchievements(next);
    return { before, after, progress };
  });

// 캡슐 랭크는 리그 캡슐 1을 깨면 열림 (한 번이라도 뒀으면 계속 열림)
export const isRankedUnlocked = (progress: Progress): boolean => earnedBadges(progress.campaign).length > 0 || progress.ranked.games > 0;
