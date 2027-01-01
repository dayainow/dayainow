import { bestMoveFor, scoreAfterMove } from '../engine/chessAI';
import { type Move, getAllLegalMoves, getGameStatus, simulateMove } from '../engine/chessEngine';
import { findMatingMoves } from '../engine/mateSolver';
import type { Snapshot } from './useChessGame';

type Board = (string | null)[][];
type Side = 'w' | 'b';

// 한 판의 흐름: 수마다 두기 전 판, 둔 쪽, 둔 수
export type TimelineStep = { before: Board; side: Side; move: Move };

// 새 판에 남아 있는 직전 결과나 추천 수 대신 현재 판의 마지막 수만 재생한다.
export function winningMove({ status, turn, history, lastMove }: Pick<Snapshot, 'status' | 'turn' | 'lastMove'> & { history: Snapshot[] }) {
  const last = history[history.length - 1];
  if (status !== 'checkmate' || turn !== 'b' || last?.turn !== 'w' || !lastMove) return null;
  return { before: last.board, move: lastMove };
}

// 무르기용 기록(Snapshot은 매 수 직전 상태)과 마지막 수로 흐름을 만듦. 무르기로 지운 수는 들어가지 않음
export const buildTimeline = (history: Snapshot[], lastMove: Move | null): TimelineStep[] =>
  history.flatMap((snapshot, i) => {
    const move = i + 1 < history.length ? history[i + 1].lastMove : lastMove;
    return move ? [{ before: snapshot.board, side: snapshot.turn, move }] : [];
  });

// 승부처: 최선의 수와 비교해 가장 크게 손해 본 내 수
export type TurningPoint = {
  index: number; // timeline 위치
  played: Move;
  best: Move;
  loss: number; // 점수 차 (폰 = 10)
  // 더 좋은 수를 두면 어떻게 됐는지
  bestReason: 'mate' | 'capture' | 'better';
  bestCaptured?: string; // 잡을 수 있었던 상대 기물 ('bR' 등)
  // 둔 수가 왜 아쉬운지
  playedReason: 'mated' | 'hangs' | 'worse';
  playedLost?: string; // 다음 수에 상대가 노리는 내 기물
  threat?: Move; // 이 수를 뒀을 때 가능한 메이트나 잡기
};

const REVIEW_DEPTH = 3; // 내 수 + 상대 응수 + 내 다음 수까지 (5×5라 한 판 분석도 금방)
const MISTAKE_THRESHOLD = 25; // 폰 두 개 반 이상 손해일 때만 실수로 봄

const sameMove = (a: Move, b: Move) => a.fromR === b.fromR && a.fromC === b.fromC && a.toR === b.toR && a.toC === b.toC;

export type ReviewPosition = { before: Board; moveNumber: number };
export type PracticedMove = ReviewPosition & { move: Move };

// 수순이 갈라지면 같은 차례라도 신호를 주지 않는다.
export function matchesReviewPosition(position: ReviewPosition, board: Board, moveNumber: number) {
  return position.moveNumber === moveNumber &&
    position.before.every((row, r) => row.every((piece, c) => piece === board[r][c]));
}

// 같은 좌표여도 상대가 다르게 응수했다면 다른 장면이다. 추천 수가 아닌 직접 맞힌 수만 비교한다.
export function matchedPractice(practiced: PracticedMove | undefined, finish: ReturnType<typeof winningMove>,
  moves: number, helped: boolean) {
  if (!practiced || !finish || helped || !sameMove(practiced.move, finish.move)) return null;
  if (!matchesReviewPosition(practiced, finish.before, moves)) return null;
  return finish.before[finish.move.fromR][finish.move.fromC];
}

// 블루가 둔 직후에는 lastMove, 레드가 응수한 뒤에는 그 응수 직전의 기록에서 찾는다.
// 무르기로 지웠거나 다른 수순으로 갈라진 연습은 실전으로 넘기지 않는다.
type MoveHistory = { history: Snapshot[]; lastMove: Move | null };

function practiceStep(practiced: PracticedMove | undefined, game: MoveHistory) {
  if (!practiced) return null;
  const index = game.history.findIndex(step => step.turn === 'w' && step.blueMoves + 1 === practiced.moveNumber);
  if (index < 0) return null;
  const before = game.history[index].board;
  const response = game.history[index + 1];
  const move = response ? response.lastMove : game.lastMove;
  if (!move || !matchedPractice(practiced, { before, move }, practiced.moveNumber, false)) return null;
  return { before, move, response, moveNumber: practiced.moveNumber };
}

export function replayedMove(practiced: PracticedMove | undefined, game: MoveHistory) {
  const step = practiceStep(practiced, game);
  return step ? step.before[step.move.fromR][step.move.fromC] : null;
}

// 설욕전에서 끝내기 전에 다시 둔 연습 수만 따로 보여 준다. 레드 응수 직전의 판을 쓴다.
export function practiceReplay(practiced: PracticedMove | undefined, game: Parameters<typeof winningMove>[0], helped: boolean) {
  if (!practiced || helped || !winningMove(game)) return undefined;
  const step = practiceStep(practiced, game);
  if (step?.response?.turn !== 'b') return undefined;
  return { before: step.before, move: step.move, after: step.response.board, moveNumber: step.moveNumber };
}

// 정답 순서가 바뀌어도 같은 수를 알아볼 수 있게 출발·도착 칸을 저장한다.
export const finishKey = (move: Move) => squareName(move.fromR, move.fromC) + squareName(move.toR, move.toC);

// 실전의 마지막 수는 복기용으로 남겨 두고, 같은 판에서 가능한 모든 메이트를 찾는다.
export function finishPuzzle(before: Board, found: readonly string[] = []) {
  const answers = findMatingMoves(before, 'w', 1);
  const remaining = answers.filter(move => !found.includes(finishKey(move)));
  return { before, answers, remaining };
}

export function tryFinish(puzzle: ReturnType<typeof finishPuzzle>, move: Move) {
  const { before, answers, remaining } = puzzle;
  if (!remaining.length || !getAllLegalMoves('w', before).some(legal => sameMove(legal, move))) return null;
  const next = remaining.filter(answer => !sameMove(answer, move));
  const grade = next.length < remaining.length ? 'solved' : answers.some(answer => sameMove(answer, move)) ? 'repeat' : 'miss';
  return { board: simulateMove(before, move), move, grade, puzzle: { ...puzzle, remaining: next } } as const;
}

const opponent = (side: Side): Side => (side === 'w' ? 'b' : 'w');

const explainBest = (before: Board, best: Move, side: Side): Pick<TurningPoint, 'bestReason' | 'bestCaptured'> => {
  if (getGameStatus(opponent(side), simulateMove(before, best)) === 'checkmate') return { bestReason: 'mate' };
  const target = before[best.toR][best.toC];
  return target ? { bestReason: 'capture', bestCaptured: target } : { bestReason: 'better' };
};

const explainPlayed = (before: Board, played: Move, side: Side, actual?: TimelineStep):
  Pick<TurningPoint, 'playedReason' | 'playedLost' | 'threat'> => {
  const after = simulateMove(before, played);
  // 메이트가 여러 가지면 실제 대국에서 당한 수를 보여 준다.
  if (actual?.side === opponent(side) && getGameStatus(side, simulateMove(after, actual.move)) === 'checkmate') {
    return { playedReason: 'mated', threat: actual.move };
  }
  const reply = bestMoveFor(after, opponent(side), 2);
  if (!reply) return { playedReason: 'worse' };
  if (getGameStatus(side, simulateMove(after, reply.move)) === 'checkmate') return { playedReason: 'mated', threat: reply.move };
  const target = after[reply.move.toR][reply.move.toC];
  return target?.[0] === side ? { playedReason: 'hangs', playedLost: target, threat: reply.move } : { playedReason: 'worse' };
};

// side(기본: 블루 = 사용자)가 둔 수 가운데 가장 아쉬운 수. 큰 실수가 없었으면 null
export const findTurningPoint = (timeline: TimelineStep[], side: Side = 'w', depth = REVIEW_DEPTH): TurningPoint | null => {
  let worst: TurningPoint | null = null;
  timeline.forEach((step, index) => {
    if (step.side !== side) return;
    const best = bestMoveFor(step.before, side, depth);
    if (!best || sameMove(best.move, step.move)) return;
    const loss = best.score - scoreAfterMove(step.before, step.move, side, depth);
    if (loss < MISTAKE_THRESHOLD || (worst && loss <= worst.loss)) return;
    worst = {
      index,
      played: step.move,
      best: best.move,
      loss,
      ...explainBest(step.before, best.move, side),
      ...explainPlayed(step.before, step.move, side, timeline[index + 1]),
    };
  });
  return worst;
};

// 연습은 끝난 대국의 한 장면만 사용한다. 원래 판과 수순에는 손대지 않는다.
export type ReviewDrill = {
  before: Board; point: TurningPoint; moveNumber: number; playedScore: number;
} & ({ kind: 'star' | 'record'; movesSaved: number } | { kind?: undefined; movesSaved?: undefined });
type DrillEffect = { kind: 'mate' | 'check' | 'promotion' | 'quiet' }
  | { kind: 'capture'; piece: string }
  | { kind: 'pawnStop'; r: number; c: number };
export type DrillAttempt = {
  board: Board; move: Move; grade: 'solved' | 'closer' | 'miss';
  allowsMate: boolean;
  comparison?: { original: Board; effect: DrillEffect; saved: boolean };
};

export const buildReviewDrill = (timeline: TimelineStep[]): ReviewDrill | null => {
  const point = findTurningPoint(timeline);
  if (!point) return null;
  const before = timeline[point.index].before;
  const moveNumber = timeline.slice(0, point.index + 1).filter(step => step.side === 'w').length;
  return { before, point, moveNumber, playedScore: scoreAfterMove(before, point.played, 'w', REVIEW_DEPTH) };
};

// 별 셋은 한 수 차이일 때만, 기록 연습은 지정된 목표 차례에 실제로 끝낼 수 있었을 때만 연다.
export function buildFinishDrill(timeline: TimelineStep[], par: number, kind: 'star' | 'record'): ReviewDrill | null {
  const movesSaved = (timeline.length + 1) / 2 - par;
  if (!Number.isInteger(par) || par < 1 || timeline.length % 2 === 0 || movesSaved < 1) return null;
  if (kind === 'star' && movesSaved !== 1) return null;
  if (timeline.some((step, i) => step.side !== (i % 2 ? 'b' : 'w'))) return null;
  const index = (par - 1) * 2;
  const { before, move: played } = timeline[index];
  const legal = getAllLegalMoves('w', before);
  if (!legal.some(move => sameMove(move, played))) return null;

  const best = legal.find(move => getGameStatus('b', simulateMove(before, move)) === 'checkmate');
  if (!best) return null;
  // 목표 수부터 실제 승리까지 모든 응수가 이어지는지 확인한다.
  let board = simulateMove(before, played);
  for (const step of timeline.slice(index + 1)) {
    if (board.some((row, r) => row.some((piece, c) => piece !== step.before[r][c]))) return null;
    if (!getAllLegalMoves(step.side, board).some(move => sameMove(move, step.move))) return null;
    board = simulateMove(board, step.move);
  }
  if (getGameStatus('b', board) !== 'checkmate') return null;
  // 즉시 메이트 여부만 판정하므로 복기 점수는 사용하지 않는다.
  return {
    kind, before, moveNumber: par, movesSaved, playedScore: 0,
    point: { index, played, best, loss: 0, playedReason: 'worse', bestReason: 'mate' },
  };
}

// 공동 정답도 있으므로 추천 수 대신 직접 찾은 수의 효과를 설명한다.
function drillEffect(before: Board, move: Move, after: Board, threat?: Move): DrillEffect {
  const status = getGameStatus('b', after);
  if (status === 'checkmate') return { kind: 'mate' };
  if (before[move.fromR][move.fromC] === 'wP' && move.toR === 0) return { kind: 'promotion' };
  const captured = before[move.toR][move.toC];
  if (captured) return { kind: 'capture', piece: captured };
  if (threat && threat.fromC !== threat.toC && after[threat.fromR][threat.fromC] === 'bP' && !after[threat.toR][threat.toC]) {
    return { kind: 'pawnStop', r: threat.toR, c: threat.toC };
  }
  return { kind: status === 'check' ? 'check' : 'quiet' };
}

export const tryDrillMove = ({ before, point, playedScore, kind }: ReviewDrill, move: Move): DrillAttempt | null => {
  if (!getAllLegalMoves('w', before).some(legal => sameMove(legal, move))) return null;
  const board = simulateMove(before, move);
  let grade: DrillAttempt['grade'];
  if (kind === 'star' || kind === 'record') {
    grade = getGameStatus('b', board) === 'checkmate' ? 'solved' : 'miss';
  } else {
    // 복기와 같은 깊이로 비교한다. 추천 수와 다른 수라도 동점이면 정답이다.
    const score = scoreAfterMove(before, move, 'w', REVIEW_DEPTH);
    grade = score === playedScore + point.loss ? 'solved' : score > playedScore ? 'closer' : 'miss';
  }
  const allowsMate = getAllLegalMoves('b', board).some(reply =>
    getGameStatus('w', simulateMove(board, reply)) === 'checkmate');
  if (grade !== 'solved') return { board, move, grade, allowsMate };
  return { board, move, grade, allowsMate, comparison: {
    original: simulateMove(before, point.played),
    effect: drillEffect(before, move, board, point.threat),
    saved: point.playedReason === 'mated' && !allowsMate,
  } };
};

// 칸 이름 (a1 = 블루 쪽 왼쪽 아래). 판이 5×5라 a~e, 1~5
export const squareName = (r: number, c: number): string => `${'abcde'[c]}${5 - r}`;
