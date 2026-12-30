import { pickAiMove } from '../engine/chessAI';
import { getLegalMovesForPiece, simulateMove } from '../engine/chessEngine';
import type { RivalStyle } from '../engine/rivalStyle';

// 세 가지 대응 모두 같은 두 수 탐색 점수를 갖는 예시. 진행 중인 대국은 읽지 않는다.
export const EXAMPLE_BOARD = [
  [null, 'wR', null, null, null],
  [null, null, null, 'bR', 'bP'],
  [null, null, null, null, 'bK'],
  [null, null, 'wP', null, null],
  ['wK', 'wB', null, 'bN', null],
];

export function rivalExample(style: RivalStyle, after: boolean) {
  const move = pickAiMove(EXAMPLE_BOARD, { depth: 2, style }, () => 0)!;
  const board = after ? simulateMove(EXAMPLE_BOARD, move) : EXAMPLE_BOARD;
  const from = { r: move.fromR, c: move.fromC };
  const to = { r: move.toR, c: move.toC };
  const focus = after ? to : from;
  const squares = getLegalMovesForPiece(focus.r, focus.c, board);
  return {
    board, focus,
    moves: style === 'guard' ? squares : [],
    captures: after && style !== 'guard' ? squares.filter(({ r, c }) => board[r][c]) : [],
  };
}
