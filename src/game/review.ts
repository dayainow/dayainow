import { bestMoveFor, scoreAfterMove } from '../engine/chessAI';
import { type Move, getGameStatus, simulateMove } from '../engine/chessEngine';
import type { Snapshot } from './useChessGame';

type Board = (string | null)[][];
type Side = 'w' | 'b';

// 한 판의 흐름: 수마다 두기 전 판, 둔 쪽, 둔 수
export type TimelineStep = { before: Board; side: Side; move: Move };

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
};

const REVIEW_DEPTH = 3; // 내 수 + 상대 응수 + 내 다음 수까지 (5×5라 한 판 분석도 금방)
const MISTAKE_THRESHOLD = 25; // 폰 두 개 반 이상 손해일 때만 실수로 봄

const sameMove = (a: Move, b: Move) => a.fromR === b.fromR && a.fromC === b.fromC && a.toR === b.toR && a.toC === b.toC;
const opponent = (side: Side): Side => (side === 'w' ? 'b' : 'w');

const explainBest = (before: Board, best: Move, side: Side): Pick<TurningPoint, 'bestReason' | 'bestCaptured'> => {
  if (getGameStatus(opponent(side), simulateMove(before, best)) === 'checkmate') return { bestReason: 'mate' };
  const target = before[best.toR][best.toC];
  return target ? { bestReason: 'capture', bestCaptured: target } : { bestReason: 'better' };
};

const explainPlayed = (before: Board, played: Move, side: Side): Pick<TurningPoint, 'playedReason' | 'playedLost'> => {
  const after = simulateMove(before, played);
  const reply = bestMoveFor(after, opponent(side), 2);
  if (!reply) return { playedReason: 'worse' };
  if (getGameStatus(side, simulateMove(after, reply.move)) === 'checkmate') return { playedReason: 'mated' };
  const target = after[reply.move.toR][reply.move.toC];
  return target?.[0] === side ? { playedReason: 'hangs', playedLost: target } : { playedReason: 'worse' };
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
      ...explainPlayed(step.before, step.move, side),
    };
  });
  return worst;
};

// 칸 이름 (a1 = 블루 쪽 왼쪽 아래). 판이 5×5라 a~e, 1~5
export const squareName = (r: number, c: number): string => `${'abcde'[c]}${5 - r}`;
