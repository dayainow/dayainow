import { INITIAL_BOARD, getAllLegalMoves, simulateMove } from '../../engine/chessEngine';
import { evaluateEnding } from '../endings';
import { type Snapshot, reviewStartAt, undoTargetIndex } from '../useChessGame';

const snap = (turn: 'w' | 'b'): Snapshot => ({
  board: INITIAL_BOARD,
  turn,
  status: 'playing',
  lastMove: null,
  lastMover: null,
  lastCaptured: null,
  lastPromoted: false,
  blueMoves: 0,
});

describe('undoTargetIndex', () => {
  it('has nothing to undo at the start', () => {
    expect(undoTargetIndex([], true)).toBeNull();
  });

  it('vs AI goes back past the AI reply to my last move', () => {
    // [내 수 직전, AI 수 직전] → 내 수 직전으로
    expect(undoTargetIndex([snap('w'), snap('b')], true)).toBe(0);
    expect(undoTargetIndex([snap('w'), snap('b'), snap('w'), snap('b')], true)).toBe(2);
    // AI가 아직 생각 중이면 내 수만 되돌림
    expect(undoTargetIndex([snap('w'), snap('b'), snap('w')], true)).toBe(2);
  });

  it('pass & play undoes one move at a time', () => {
    expect(undoTargetIndex([snap('w'), snap('b')], false)).toBe(1);
  });
});

describe('reviewStartAt', () => {
  it('keeps a playable blue turn including the first move and a checked king', () => {
    const first = snap('w');
    const checked: Snapshot = { ...first, status: 'check', blueMoves: 1 };
    const history = [first, snap('b'), checked];
    expect(reviewStartAt(history, 0)).toEqual({ position: first, history: [] });
    expect(reviewStartAt(history, 2)?.position).toEqual(checked);
    for (const index of [-1, 1, 3]) expect(reviewStartAt(history, index)).toBeNull();
    for (const status of ['checkmate', 'stalemate', 'draw'] as const) {
      expect(reviewStartAt([{ ...first, status }], 0)).toBeNull();
    }
  });

  it('restores the original line after undo and counts the current board only once', () => {
    // 양쪽 나이트가 한 번씩 나왔다가 돌아오면 첫 배치가 두 번째로 나타난다.
    const line = [snap('w')];
    for (const [from, to] of [[21, 10], [1, 12], [10, 21], [12, 1]]) {
      const { board, turn, blueMoves } = line[line.length - 1];
      const move = getAllLegalMoves(turn, board).find(m => m.fromR * 5 + m.fromC === from && m.toR * 5 + m.toC === to)!;
      line.push({ ...snap(turn === 'w' ? 'b' : 'w'), board: simulateMove(board, move),
        lastMove: move, lastMover: board[move.fromR][move.fromC], blueMoves: blueMoves + Number(turn === 'w') });
    }
    const saved = reviewStartAt(line, 4)!;
    line.length = 2;
    expect(saved.history).toHaveLength(4);
    expect(saved.position).toMatchObject({ board: INITIAL_BOARD, blueMoves: 2, lastMover: 'bN', turn: 'w' });
    expect(evaluateEnding(saved.history, saved.position).reason).toBeUndefined();
    expect(evaluateEnding([...saved.history, ...saved.history], saved.position).reason).toBe('repetition');
  });
});
