import { buildStageBoard, STAGES } from '../../campaign/stages';
import { EXAMPLE_BOARD, rivalExample } from '../../rules/rivalExample';
import { bestMoveFor, pickAiMove, scoreAfterMove } from '../chessAI';
import { getAllLegalMoves, getGameStatus, simulateMove } from '../chessEngine';
import type { RivalStyle } from '../rivalStyle';
import { place } from '../testing';

const styles: RivalStyle[] = ['attack', 'trap', 'guard'];

describe('rival styles', () => {
  it('includes every style in each capsule', () => {
    for (const world of new Set(STAGES.map(stage => stage.world))) {
      expect(new Set(STAGES.filter(stage => stage.world === world).map(stage => stage.ai.style))).toEqual(new Set(styles));
    }
  });

  it('moves an exposed knight away from the blue king instead of leaving it undefended', () => {
    const board = place({ '0,1': 'bN', '0,2': 'wK', '1,4': 'bR', '2,4': 'bK', '4,0': 'wB', '4,1': 'wR' });
    expect(getAllLegalMoves('w', board)).toContainEqual({ fromR: 0, fromC: 2, toR: 0, toC: 1 });
    const escape = pickAiMove(board, { depth: 1, style: 'guard' }, () => 0)!;
    expect(board[escape.fromR][escape.fromC]).toBe('bN');
    const replies = getAllLegalMoves('w', simulateMove(board, escape));
    expect(replies.some(m => m.toR === escape.toR && m.toC === escape.toC)).toBe(false);
  });

  it('shows three different real replies to one position at the same search score', () => {
    const attack = rivalExample('attack', true);
    const trap = rivalExample('trap', true);
    const guard = rivalExample('guard', true);
    expect(getGameStatus('w', attack.board)).toBe('check');
    expect(attack.board[1][0]).toBe('bR');
    expect(attack.captures).toEqual([{ r: 4, c: 0 }]);
    expect(trap.board[2][2]).toBe('bN');
    expect(trap.captures.map(({ r, c }) => trap.board[r][c]).sort()).toEqual(['wB', 'wR']);
    expect(rivalExample('guard', false).moves).toHaveLength(2);
    expect(guard.board[3][3]).toBe('bK');
    expect(guard.moves).toHaveLength(5);
    const best = bestMoveFor(EXAMPLE_BOARD, 'b', 2)!;
    for (const style of styles) {
      const before = rivalExample(style, false);
      expect(before.board).toBe(EXAMPLE_BOARD);
      for (const seed of [0, 0.5, 0.9999]) {
        const reply = pickAiMove(EXAMPLE_BOARD, { depth: 2, style }, () => seed)!;
        expect(before.focus).toEqual({ r: reply.fromR, c: reply.fromC });
        expect(simulateMove(EXAMPLE_BOARD, reply)).toEqual(rivalExample(style, true).board);
        expect(scoreAfterMove(EXAMPLE_BOARD, reply, 'b', 2)).toBe(best.score);
      }
    }
  });

  it('offers a pawn that can be recaptured if the blue rook takes the bait', () => {
    const board = place({ '0,1': 'bK', '1,2': 'bP', '0,2': 'bR', '2,0': 'wR', '4,4': 'wK' });
    const bait = pickAiMove(board, { depth: 1, style: 'trap' }, () => 0)!;
    expect(bait).toEqual({ fromR: 1, fromC: 2, toR: 2, toC: 2 });
    const next = simulateMove(board, bait);
    const take = { fromR: 2, fromC: 0, toR: 2, toC: 2 };
    expect(getAllLegalMoves('w', next)).toContainEqual(take);
    const response = pickAiMove(simulateMove(next, take), { depth: 1, style: 'trap' });
    expect(response).toEqual({ fromR: 0, fromC: 2, toR: 2, toC: 2 });
  });

  it.each(styles)('%s preserves forced mate, no moves and the configured blunder branch', style => {
    const board = place({ '4,4': 'wK', '3,3': 'wP', '3,4': 'wP', '0,0': 'bR', '0,2': 'bK' });
    const move = pickAiMove(board, { depth: 3, style }, () => 0)!;
    expect(getGameStatus('w', simulateMove(board, move))).toBe('checkmate');
    const stuck = place({ '0,0': 'bK', '2,1': 'wQ', '4,4': 'wK' });
    expect(pickAiMove(stuck, { depth: 1, style })).toBeNull();
    expect(pickAiMove(board, { depth: 2, style, blunder: 0.2 }, () => 0)).toEqual(getAllLegalMoves('b', board)[0]);
  });

  // 풀 윈도우로 각 수를 독립 평가해 alpha에서 잘린 열세 수가 동점으로 섞이지 않는지 확인.
  it('keeps the exact best score at all league depths on normal and shuffled boards', () => {
    for (const stage of STAGES) {
      for (const shuffle of [false, true]) {
        const initial = buildStageBoard(stage, shuffle, () => 0.67);
        const board = simulateMove(initial, { fromR: 3, fromC: 2, toR: 2, toC: 2 });
        const expected = bestMoveFor(board, 'b', stage.ai.depth)!;
        const reply = pickAiMove(board, stage.ai, () => 0.95)!;
        expect(getAllLegalMoves('b', board)).toContainEqual(reply);
        expect(scoreAfterMove(board, reply, 'b', stage.ai.depth)).toBe(expected.score);
      }
    }
  });
});
