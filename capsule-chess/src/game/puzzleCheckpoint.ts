import { type Move, getAllLegalMoves, simulateMove } from '../engine/chessEngine';
import { findMatingMoves, forcesMate } from '../engine/mateSolver';
import type { DailyPuzzle } from '../puzzles/daily';

// 응수까지 끝난 블루 차례만 저장한다. 같은 문제에서도 레드의 응수는 매번 다를 수 있다.
export type PuzzleCheckpoint = {
  moves: Move[];
  attempts: number;
  hints: number;
  hintActive: boolean;
};

export type DailyCheckpoint = PuzzleCheckpoint & { dateKey: string };

export function resumePuzzle(puzzle: DailyPuzzle, saved?: DailyCheckpoint) {
  if (!saved || saved.dateKey !== puzzle.dateKey) return null;
  const { moves, attempts, hints, hintActive } = saved;
  if (!Number.isSafeInteger(attempts) || attempts < 1 || !Number.isSafeInteger(hints) || hints < 0 ||
      typeof hintActive !== 'boolean' || (hintActive && !hints) ||
      !Array.isArray(moves) || moves.length % 2 !== 0 || moves.length >= puzzle.mateIn * 2) return null;

  // 저장한 좌표를 그대로 판에 적용하지 않고 오늘 시작 위치에서 합법 수를 재생한다.
  let { board, mateIn: movesLeft } = puzzle;
  for (const [i, move] of moves.entries()) {
    const blue = i % 2 === 0;
    const legal = getAllLegalMoves(blue ? 'w' : 'b', board).find(m =>
      m.fromR === move?.fromR && m.fromC === move.fromC && m.toR === move.toR && m.toC === move.toC);
    if (!legal) return null;
    board = simulateMove(board, legal);
    if (blue && !forcesMate(board, 'w', movesLeft)) return null;
    if (!blue) movesLeft--;
  }
  const hint = hintActive ? findMatingMoves(board, 'w', movesLeft)[0] : null;
  return {
    board, movesLeft, moves, attempts, hints,
    hintSquare: hint ? { r: hint.fromR, c: hint.fromC } : null,
  };
}
