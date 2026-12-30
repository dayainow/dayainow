import { BOARD_SIZE, type Move, PIECE_VALUES, findKing, getAllLegalMoves, getLegalMovesForPiece, isInCheck, simulateMove } from './chessEngine';

export type RivalStyle = 'attack' | 'trap' | 'guard';
type Board = (string | null)[][];

// 킹이 다음에 실제로 갈 수 있는 칸만 센다. 자기 기물로 막힌 칸도 탈출구가 아니다.
function exits(board: Board, side: 'b' | 'w') {
  const king = findKing(side, board);
  return king ? getLegalMovesForPiece(king.r, king.c, board).length : 0;
}

function canRecapture(board: Board, capture: Move) {
  const after = simulateMove(board, capture);
  return getAllLegalMoves('b', after).some(reply => reply.toR === capture.toR && reply.toC === capture.toC);
}

// 블루가 어떤 수로 잡든 레드가 바로 되잡을 수 없는 기물은 노출된 것으로 본다.
// 킹을 체크 중이면 체크를 풀지 못하는 잡기는 합법 수에 들어오지 않는다.
function guardScore(board: Board) {
  const exposed = new Set<number>();
  for (const capture of getAllLegalMoves('w', board)) {
    if (board[capture.toR][capture.toC] && !canRecapture(board, capture)) {
      exposed.add(capture.toR * BOARD_SIZE + capture.toC);
    }
  }
  return exits(board, 'b') - 10 * exposed.size;
}

function trapScore(board: Board, move: Move) {
  const { toR, toC } = move;
  const piece = board[toR][toC]!;
  // 방금 둔 기물로 둘 이상을 동시에 노리거나, 더 비싼 기물이 잡으러 오면 되잡을 자리를 선호한다.
  const targets = getLegalMovesForPiece(toR, toC, board).filter(({ r, c }) => board[r][c]);
  const bait = getAllLegalMoves('w', board).some(capture =>
    capture.toR === toR && capture.toC === toC &&
    PIECE_VALUES[board[capture.fromR][capture.fromC]![1]] > PIECE_VALUES[piece[1]] &&
    canRecapture(board, capture));
  return (bait ? 10 : 0) + (targets.length >= 2 ? 10 : 0) + targets.length;
}

// 미니맥스가 동점으로 판정한 후보들만 비교한다. 이 점수를 탐색의 기물 점수에 더하지 않는다.
export function chooseRivalMove(board: Board, moves: Move[], style: RivalStyle, random: () => number): Move {
  if (moves.length === 1) return moves[0];
  const choices: Move[] = [];
  let highest = -Infinity;
  for (const move of moves) {
    const next = simulateMove(board, move);
    const score = style === 'attack' ? (isInCheck('w', next) ? 10 : 0) - exits(next, 'w')
      : style === 'guard' ? guardScore(next) : trapScore(next, move);
    if (score > highest) {
      highest = score;
      choices.length = 0;
    }
    if (score === highest) choices.push(move);
  }
  return choices[Math.floor(random() * choices.length)];
}
