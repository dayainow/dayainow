import { getAllLegalMoves, getGameStatus, simulateMove } from '../../engine/chessEngine';
import { dictionaries } from '../../i18n';
import { TRIAL_BOARD } from '../skinTrial';
import { COLLECTION, SKINS, availableSkin } from '../skins';

it('lets a player escape check by taking the rook and promoting in one move', () => {
  const original = TRIAL_BOARD.map(row => [...row]);
  expect(getGameStatus('w', TRIAL_BOARD)).toBe('check');
  const moves = getAllLegalMoves('w', TRIAL_BOARD);
  expect(moves).toEqual([{ fromR: 1, fromC: 2, toR: 0, toC: 3 }]);
  expect(TRIAL_BOARD[0][3]).toBe('bR');
  const final = simulateMove(TRIAL_BOARD, moves[0]);
  expect(final[0][3]).toBe('wQ');
  expect(getGameStatus('b', final)).toBe('playing');
  expect(TRIAL_BOARD).toEqual(original);
});

it('has six distinct names per language and only accepts known skin ids', () => {
  for (const strings of Object.values(dictionaries)) {
    expect(new Set(SKINS.map(id => strings.skins.names[id])).size).toBe(SKINS.length);
  }
  const empty = { campaign: {}, shiny: {} };
  for (const id of COLLECTION) expect(availableSkin(id, empty)).toBe(id);
  for (const id of ['toString', '__proto__', null, 'grove', ['dragon']]) expect(availableSkin(id, empty)).toBe('classic');
});
