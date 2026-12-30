import type { AiPolicy } from '../engine/chessAI';
import type { RivalStyle } from '../engine/rivalStyle';
import { INITIAL_BOARD } from '../engine/chessEngine';
import { restoreShuffle, shuffledBoard } from '../engine/shuffle';
import { MOVE_LIMIT } from '../game/endings';

export type Stage = {
  id: number;
  world: number; // 캡슐 번호 (5단계씩 묶음)
  ai: AiPolicy & { style: RivalStyle };
  removed: string[]; // 시작할 때 빼 두는 레드(AI) 기물
  par: number; // 이 수 안에 이기면 별 3개
};

// 난이도 표. 조정할 때는 scripts/campaign-balance.ts로 시뮬레이션해서 곡선을 확인
// [AI 깊이, 실수 확률, 빼 둘 레드 기물, 별 3개 목표 수, 라이벌 성향]
const TABLE: [number, number, string[], number, RivalStyle][] = [
  // 1번째 캡슐: 규칙에 익숙해지기 (초보도 대부분 깰 수 있게)
  [1, 0.5, ['bR', 'bN', 'bB', 'bQ'], 7, 'attack'],
  [1, 0.3, ['bN', 'bB', 'bQ'], 7, 'guard'],
  [1, 0.3, ['bR', 'bQ'], 8, 'trap'],
  [1, 0.3, ['bQ'], 9, 'attack'],
  [1, 0.5, [], 11, 'guard'],
  // 2번째 캡슐: 상대의 응수를 보는 AI. 캡슐 마지막 단계는 보스처럼 조금 어렵게
  [2, 0.3, ['bQ'], 11, 'attack'],
  [2, 0.3, ['bR'], 13, 'trap'],
  [2, 0.2, ['bN'], 15, 'attack'],
  [2, 0.3, [], 15, 'guard'],
  [2, 0.2, [], 16, 'attack'],
  // 3번째 캡슐: 첫 단계는 한숨 돌리게 조금 쉽게
  [3, 0.2, ['bR'], 16, 'trap'],
  [3, 0.2, ['bB'], 16, 'attack'],
  [3, 0.2, [], 17, 'trap'],
  [3, 0.1, ['bN'], 17, 'guard'],
  [3, 0.15, [], 18, 'trap'],
  // 4번째 캡슐: 두 번씩 주고받는 것까지 읽는 AI
  [4, 0.2, ['bN'], 18, 'attack'],
  [4, 0.15, ['bB'], 19, 'guard'],
  [4, 0.1, ['bN'], 19, 'trap'],
  [4, 0.15, [], 20, 'attack'],
  [4, 0.08, [], 21, 'guard'],
];

export const STAGES: Stage[] = TABLE.map(([depth, blunder, removed, par, style], i) => ({
  id: i + 1,
  world: Math.floor(i / 5) + 1,
  ai: { depth, blunder, style },
  removed,
  par,
}));

export const MAX_STARS = STAGES.length * 3;

export const validMoves = (moves: unknown): moves is number =>
  typeof moves === 'number' && Number.isInteger(moves) && moves > 0 && moves <= Math.ceil(MOVE_LIMIT / 2);

export const getStage = (id: number): Stage | undefined => STAGES.find(s => s.id === id);

type Board = typeof INITIAL_BOARD;
const withHandicap = (stage: Stage, board: Board) =>
  board.map(row => row.map(piece => (piece && stage.removed.includes(piece) ? null : piece)));

// 셔플 리매치에서도 상대의 핸디캡은 원래 단계와 같다.
export const buildStageBoard = (stage: Stage, shuffle = false, random = Math.random): Board =>
  withHandicap(stage, shuffle ? shuffledBoard(random) : INITIAL_BOARD);

export function restoreStageShuffle(stage: Stage, order: unknown): Board | null {
  const board = restoreShuffle(order);
  return board && withHandicap(stage, board);
}

export type RestartMode = 'same' | 'shuffle' | 'league';

export function restartStageBoard(stage: Stage, opening: Board, mode: RestartMode, random = Math.random): Board {
  if (mode === 'same') return opening;
  if (mode === 'league') return buildStageBoard(stage);
  return withHandicap(stage, shuffledBoard(random, opening));
}

// 무르기·힌트·복기 중 하나라도 쓰면 받을 수 있는 최대 별
export const UNDO_STAR_CAP = 2;
const twoStarLimit = (stage: Stage) => stage.par + 6;

// 승리한 수까지 포함해 실제로 받을 별을 계산한다.
export const starsFor = (stage: Stage, blueMoves: number, helpUsed = 0): number => {
  const stars = blueMoves <= stage.par ? 3 : blueMoves <= twoStarLimit(stage) ? 2 : 1;
  return helpUsed > 0 ? Math.min(stars, UNDO_STAR_CAP) : stars;
};

// 진행 중에는 내 다음 수로 이겼을 때 받을 별을 안내한다. 별 하나는 수 제한이 없다.
export const starGoal = (stage: Stage, blueMoves: number, helpUsed = 0): { stars: number; remaining: number | null } => {
  const stars = starsFor(stage, blueMoves + 1, helpUsed);
  const limit = stars === 3 ? stage.par : stars === 2 ? twoStarLimit(stage) : null;
  return { stars, remaining: limit === null ? null : limit - blueMoves };
};

export const isStageUnlocked = (campaign: Record<string, number>, id: number): boolean =>
  id === 1 || (campaign[id - 1] ?? 0) > 0;

export type StarChallenge = { stage: Stage; best: number; target: number; stars: 2 | 3 };

export function stageStarChallenge(
  stage: Stage, campaign: Record<string, number>, bestMoves: Record<string, number>,
): StarChallenge | null {
  const current = campaign[stage.id];
  if ((current !== 1 && current !== 2) || !isStageUnlocked(campaign, stage.id)) return null;
  const best = bestMoves[stage.id];
  const target = current === 1 ? twoStarLimit(stage) : stage.par;
  if (!Number.isInteger(best) || best <= target || best > Math.ceil(MOVE_LIMIT / 2)) return null;
  return { stage, best, target, stars: current === 1 ? 2 : 3 };
}

// 앨범에서 다음 별까지 가장 적게 줄이면 되는 판을 고른다.
// 같은 차이라면 별 셋에 먼저 도전하고, 목표까지 같으면 앞 단계를 유지한다.
export function nextStarChallenge(
  campaign: Record<string, number>, bestMoves: Record<string, number>, limit: number, excludeId?: number,
): StarChallenge | null {
  let choice: StarChallenge | null = null;
  for (const stage of STAGES) {
    if (stage.id > limit) break;
    if (stage.id === excludeId) continue;
    const candidate = stageStarChallenge(stage, campaign, bestMoves);
    if (!candidate) continue;
    if (choice) {
      const gap = candidate.best - candidate.target;
      const previousGap = choice.best - choice.target;
      if (gap > previousGap || (gap === previousGap && candidate.stars <= choice.stars)) continue;
    }
    choice = candidate;
  }
  return choice;
}

type ChallengeProgress = { campaign: Record<string, number>; bestMoves: Record<string, number> };

// 별을 더 따거나 이미 별 셋인 판의 최단 기록을 깼을 때만 다른 상대를 권한다.
// 복기로 별만 올린 경우와 첫 측정은 이전 기록을 단축한 판에 포함하지 않는다.
export function followupStarChallenge(
  stage: Stage, before: ChallengeProgress, after: ChallengeProgress, limit: number,
): StarChallenge | null {
  const previous = before.bestMoves[stage.id];
  const best = after.bestMoves[stage.id];
  if (!Number.isInteger(previous) || !Number.isInteger(best) || best < 1 || best >= previous) return null;
  const oldStars = before.campaign[stage.id];
  const stars = after.campaign[stage.id];
  const goalMet = oldStars === 1 ? stars === 2 || stars === 3 : (oldStars === 2 || oldStars === 3) && stars === 3;
  if (!goalMet) return null;
  return nextStarChallenge(after.campaign, after.bestMoves, limit, stage.id);
}

// 홈의 "이어하기": 열려 있으면서 아직 못 깬 첫 단계. 다 깼으면 null
export const nextStageId = (campaign: Record<string, number>): number | null =>
  STAGES.find(s => isStageUnlocked(campaign, s.id) && !(campaign[s.id] > 0))?.id ?? null;

export const clearedStageCount = (campaign: Record<string, number>): number =>
  STAGES.filter(s => (campaign[s.id] ?? 0) > 0).length;
