import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { setAnalyticsSink } from './analytics';
import { isSkin } from './campaign/skins';
import { daysBetween, toDateKey } from './utils/date';

// 관찰 테스트 전용. 출시 빌드와 일반 개발 서버에서는 기록하지 않는다.
export const PLAYTEST = __DEV__ && process.env.EXPO_PUBLIC_PLAYTEST === '1';
const KEY = 'playtest:v1';

export const startSample = (now: Date) => ({
  started: now.getTime(),
  day: toDateKey(now),
  visits: [0],
  puzzleDays: [] as number[],
  solvedDays: [] as number[],
  dailyPracticeMoves: 0, dailyPracticeSolves: 0,
  firstMoveSec: null as number | null,
  firstFinishSec: null as number | null,
  firstWinSec: null as number | null,
  starts: 0, finishes: 0, wins: 0, hints: 0, reviewRetries: 0, practiceReturns: 0,
  leagueWins: 0, shuffleWins: 0, nextMoves: 0, shuffleMoves: 0, retryMoves: 0,
  revengeMoves: 0, comebackWins: 0,
  skins: {
    stellar: skinCounts(), grove: skinCounts(), dragon: skinCounts(), fox: skinCounts(), mech: skinCounts(),
  },
});

function skinCounts() {
  return { previews: 0, trials: 0, equips: 0, games: 0 };
}

type Sample = ReturnType<typeof startSample>;
const include = (days: number[], day: number) => days.includes(day) ? days : [...days, day];

// 한 설치의 첫 8개 현지 날짜(D0~D7)만 집계한다. 수순, 기기 ID, 개별 이벤트 목록은 남기지 않는다.
export function observe(sample: Sample, event: string, props: Record<string, unknown>, now: Date): Sample {
  const day = daysBetween(sample.day, toDateKey(now));
  if (day < 0 || day > 7) return sample;
  const seconds = Math.max(0, Math.round((now.getTime() - sample.started) / 1000));
  if (event === 'app_open') return { ...sample, visits: include(sample.visits, day) };
  if (event === 'daily_open' && !props.solved) return { ...sample, puzzleDays: include(sample.puzzleDays, day) };
  if (event === 'daily_solved') return { ...sample, solvedDays: include(sample.solvedDays, day) };
  if (event === 'daily_practice_move') return { ...sample, dailyPracticeMoves: (sample.dailyPracticeMoves ?? 0) + 1 };
  if (event === 'practice_solved' && props.dailyChain) {
    return { ...sample, dailyPracticeSolves: (sample.dailyPracticeSolves ?? 0) + 1 };
  }
  const skin = props.skin;
  if (isSkin(skin) && skin !== 'classic') {
    const key = event === 'skin_preview' ? 'previews' : event === 'skin_trial' ? 'trials'
      : event === 'skin_equip' ? 'equips' : event === 'stage_first_move' ? 'games' : null;
    if (key) {
      const skins = sample.skins ?? startSample(now).skins;
      const stats = { ...skinCounts(), ...skins[skin] };
      sample = { ...sample, skins: { ...skins, [skin]: { ...stats, [key]: stats[key] + 1 } } };
    }
  }
  if (event === 'stage_first_move' && props.revenge) {
    sample = { ...sample, revengeMoves: (sample.revengeMoves ?? 0) + 1 };
  }
  if (event === 'stage_end' && props.result === 'win') {
    if (props.revenge) sample = { ...sample, comebackWins: (sample.comebackWins ?? 0) + 1 };
    const key = props.shuffle ? 'shuffleWins' : 'leagueWins';
    sample = { ...sample, [key]: (sample[key] ?? 0) + 1 };
  }
  if (event === 'stage_first_move' && props.followup) {
    const key = props.followup === 'next' ? 'nextMoves' : props.followup === 'shuffle' ? 'shuffleMoves' : 'retryMoves';
    sample = { ...sample, [key]: (sample[key] ?? 0) + 1 };
  }
  if (props.stage !== 1 || props.shuffle) return sample;
  switch (event) {
    case 'stage_start':
      return { ...sample, starts: sample.starts + 1, reviewRetries: sample.reviewRetries + Number(props.source === 'review') };
    case 'stage_first_move':
      return { ...sample, firstMoveSec: sample.firstMoveSec ?? seconds };
    case 'stage_hint':
      return { ...sample, hints: sample.hints + 1 };
    case 'practice_return':
      return { ...sample, practiceReturns: sample.practiceReturns + 1 };
    case 'stage_end':
      return {
        ...sample, finishes: sample.finishes + 1, firstFinishSec: sample.firstFinishSec ?? seconds,
        wins: sample.wins + Number(props.result === 'win'),
        firstWinSec: sample.firstWinSec ?? (props.result === 'win' ? seconds : null),
      };
    default: return sample;
  }
}

let queue = Promise.resolve();
async function readSample(): Promise<Sample | null> {
  const raw = await AsyncStorage.getItem(KEY);
  return raw ? JSON.parse(raw) : null;
}

function record(event: string, props: Record<string, unknown>) {
  const now = new Date();
  queue = queue.then(async () => {
    const sample = await readSample() ?? startSample(now);
    const next = observe(sample, event, props, now);
    if (next !== sample) await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }).catch(() => {});
}

export function beginPlaytest() {
  setAnalyticsSink(record);
  record('app_open', {});
  const subscription = AppState.addEventListener('change', state => {
    if (state === 'active') record('app_open', {});
  });
  return () => {
    subscription.remove();
    setAnalyticsSink(null);
  };
}

export async function playtestSummary() {
  await queue;
  const sample = await readSample();
  if (!sample) return '';
  const { started, day, ...summary } = sample;
  return JSON.stringify({ ...summary, dayIndex: daysBetween(day, toDateKey(new Date())) }, null, 2);
}

export function resetSample() {
  queue = queue.then(() => AsyncStorage.removeItem(KEY)).catch(() => {});
  return queue;
}
