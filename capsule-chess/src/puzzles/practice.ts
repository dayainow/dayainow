import { decodeBoard } from './codec';
import practice from './practice.json';

// 시도·힌트는 처음 푼 기록 그대로 두고, 나중에 얻은 별만 추가한다.
export type PracticeRecord = { attempts: number; hints: number; replayStar?: true };

// 퍼즐 도장: 데일리와 겹치지 않는 연습 퍼즐 (scripts/generate-puzzles.ts로 생성, 1수 → 2수 → 3수 순서)
export type PracticePuzzle = {
  number: number; // 1부터
  board: (string | null)[][];
  mateIn: number;
};

export const PRACTICE_COUNT = practice.puzzles.length;

export const getPracticePuzzle = (number: number): PracticePuzzle | undefined => {
  const entry = practice.puzzles[number - 1];
  return entry ? { number, board: decodeBoard(entry.b), mateIn: entry.n } : undefined;
};

// 같은 수(1수·2수·3수) 메이트끼리 묶은 구간 [첫 번호, 끝 번호]
export const PRACTICE_SECTIONS: { mateIn: number; from: number; to: number }[] = practice.puzzles.reduce<
  { mateIn: number; from: number; to: number }[]
>((sections, puzzle, i) => {
  const last = sections[sections.length - 1];
  if (last && last.mateIn === puzzle.n) last.to = i + 1;
  else sections.push({ mateIn: puzzle.n, from: i + 1, to: i + 1 });
  return sections;
}, []);

// 순서대로 풀어야 다음 퍼즐이 열림
export const isPracticeUnlocked = (solved: Record<string, unknown>, number: number): boolean =>
  number === 1 || !!solved[number - 1];

export const hasPracticeStar = (record?: PracticeRecord): boolean =>
  record?.replayStar === true || (record?.attempts === 1 && record.hints === 0);

// 목록과 결과 창에서 같은 기준을 쓴다. 미해결 문제는 별 재도전으로 열지 않는다.
export function practiceStarProgress(practice: Record<string, PracticeRecord>, limit = PRACTICE_COUNT) {
  let solved = 0;
  let stars = 0;
  let nextStar: number | null = null;
  for (let n = 1; n <= Math.min(limit, PRACTICE_COUNT); n++) {
    const record = practice[n];
    if (!record) continue;
    solved++;
    if (hasPracticeStar(record)) stars++;
    else if (nextStar === null && isPracticeUnlocked(practice, n)) nextStar = n;
  }
  return { solved, stars, nextStar };
}

// 전체판은 1수 → 2수 → 3수, 1수만 있는 체험판은 서로 다른 세 문제.
// 다시 뽑을 때는 직전 세 문제를 모두 제외한다.
export function drawPracticeTrio(limit: number, previous: PracticePuzzle[] = [], random = Math.random): PracticePuzzle[] {
  const used = new Set(previous.map(p => p.number));
  const sections = PRACTICE_SECTIONS.filter(section => section.from <= limit);
  const trio: PracticePuzzle[] = [];
  for (let i = 0; i < 3; i++) {
    const section = sections[i] ?? sections[0];
    if (!section) throw new RangeError('No practice puzzles available');
    const pool: number[] = [];
    for (let n = section.from; n <= Math.min(limit, section.to); n++) {
      if (!used.has(n)) pool.push(n);
    }
    if (!pool.length) throw new RangeError('Not enough distinct practice puzzles');
    const number = pool[Math.floor(random() * pool.length)];
    used.add(number);
    trio.push(getPracticePuzzle(number)!);
  }
  return trio;
}

// 별은 원래 문제의 자리에 두고, 이번에 풀 번호만 추린다.
export function startTrioRound(keep: readonly boolean[] = []) {
  const scores = [0, 1, 2].map(i => keep[i] === true);
  const order = scores.flatMap((won, i) => won ? [] : [i]);
  return { scores, order, step: 0 };
}

export function scoreTrioPuzzle(round: ReturnType<typeof startTrioRound>, star: boolean) {
  const slot = round.order[round.step];
  return round.scores.map((won, i) => i === slot ? star : won);
}

// 이어서 풀 퍼즐: 열려 있으면서 아직 못 푼 첫 번호 (다 풀었으면 null)
export const nextPracticeNumber = (solved: Record<string, unknown>, limit = PRACTICE_COUNT): number | null => {
  for (let n = 1; n <= Math.min(limit, PRACTICE_COUNT); n++) if (!solved[n]) return n;
  return null;
};

// 몸풀이는 1수 문제만 쓴다. 다 푼 뒤에는 날짜나 대결 횟수에 따라 복습할 문제를 바꾼다.
export const warmupNumber = (solved: Record<string, unknown>, limit: number, round: number) => {
  const end = Math.min(PRACTICE_SECTIONS[0].to, limit);
  return nextPracticeNumber(solved, end) ?? 1 + ((round % end) + end) % end;
};
