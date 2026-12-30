import { simulateMove } from '../../engine/chessEngine';
import { findMatingMoves, isCheckmated, pickStubbornReply } from '../../engine/mateSolver';
import { dailyPuzzleForKey } from '../../puzzles/daily';
import { type DailyCheckpoint, resumePuzzle } from '../puzzleCheckpoint';

const puzzle = dailyPuzzleForKey('2026-10-01');
const queen = { fromR: 0, fromC: 0, toR: 0, toC: 2 };
const king = { fromR: 2, fromC: 4, toR: 1, toC: 4 };
const saved: DailyCheckpoint = { dateKey: puzzle.dateKey, moves: [queen, king], attempts: 3, hints: 2, hintActive: true };

it('restores the last move, remaining mate and active hint without counting it twice', () => {
  const restored = resumePuzzle(puzzle, saved)!;
  expect(restored).toMatchObject({ attempts: 3, hints: 2, movesLeft: 1, hintSquare: { r: 4, c: 1 } });
  expect(restored.moves.at(-1)).toEqual(king);
  expect(isCheckmated('b', simulateMove(restored.board, { fromR: 4, fromC: 1, toR: 1, toC: 1 }))).toBe(true);
});

it('replays both actual replies in a three-move puzzle', () => {
  const three = dailyPuzzleForKey('2026-10-04');
  let board = three.board;
  const moves = [];
  for (let remaining = 3; remaining > 1; remaining--) {
    const [move] = findMatingMoves(board, 'w', remaining);
    const after = simulateMove(board, move);
    const reply = pickStubbornReply(after, 'w', remaining)!;
    moves.push(move, reply);
    board = simulateMove(after, reply);
  }
  const restored = resumePuzzle(three, { ...saved, dateKey: three.dateKey, moves, hintActive: false });
  expect(restored).toMatchObject({ board, movesLeft: 1, hintSquare: null });
});

it.each([
  { dateKey: '2026-09-30' }, { attempts: 0 }, { hints: -1 }, { moves: [queen] },
  { moves: [queen, king, queen, king] }, { moves: [king, queen] },
  { moves: [queen, { ...king, toR: -1 }] }, { moves: [{ ...queen, toR: 1, toC: 0 }, king] },
])('discards stale, corrupt or losing lines %j', overrides => {
  expect(resumePuzzle(puzzle, { ...saved, ...overrides })).toBeNull();
});
