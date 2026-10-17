import { place } from '../../engine/testing';
import { type TimelineStep, buildTimeline, findTurningPoint, squareName } from '../review';
import type { Snapshot } from '../useChessGame';

const move = (fromR: number, fromC: number, toR: number, toC: number) => ({ fromR, fromC, toR, toC });

describe('timeline', () => {
  it('pairs each position with the move played from it', () => {
    const b0 = place({ '4,4': 'wK', '0,4': 'bK', '3,0': 'wP' });
    const b1 = place({ '4,4': 'wK', '0,4': 'bK', '2,0': 'wP' });
    const snapshot = (board: typeof b0, turn: 'w' | 'b', lastMove: ReturnType<typeof move> | null) =>
      ({ board, turn, status: 'playing', lastMove, lastMover: null, lastCaptured: null, lastPromoted: false, blueMoves: 0 }) as Snapshot;
    const timeline = buildTimeline([snapshot(b0, 'w', null), snapshot(b1, 'b', move(3, 0, 2, 0))], move(0, 4, 1, 4));
    expect(timeline).toEqual([
      { before: b0, side: 'w', move: move(3, 0, 2, 0) },
      { before: b1, side: 'b', move: move(0, 4, 1, 4) },
    ]);
  });
});

describe('turning point', () => {
  it('finds a hanging queen when a free rook was there to take', () => {
    // 퀸으로 룩을 바로 잡을 수 있었는데, 룩 바로 아래로 들어가 퀸을 내줌
    // (레드 폰이 없으면 룩을 잡는 순간 레드가 둘 곳이 없어 무승부가 되므로 폰을 하나 둠)
    const before = place({ '4,4': 'wK', '3,2': 'wQ', '0,4': 'bK', '1,2': 'bR', '1,0': 'bP' });
    const quiet = place({ '4,4': 'wK', '3,0': 'wP', '0,4': 'bK', '1,0': 'bP' });
    const timeline: TimelineStep[] = [
      { before: quiet, side: 'w', move: move(3, 0, 2, 0) },
      { before: quiet, side: 'b', move: move(1, 0, 2, 0) },
      { before, side: 'w', move: move(3, 2, 2, 2) },
    ];
    const point = findTurningPoint(timeline)!;
    expect(point.index).toBe(2);
    expect(point.best).toEqual(move(3, 2, 1, 2));
    expect(point.bestReason).toBe('capture');
    expect(point.bestCaptured).toBe('bR');
    expect(point.playedReason).toBe('hangs');
    expect(point.playedLost).toBe('wQ');
  });

  it('finds a missed checkmate', () => {
    // 룩을 끝 줄로 올리면 바로 체크메이트였음
    const before = place({ '4,4': 'wK', '3,2': 'wR', '0,0': 'bK', '1,0': 'bP', '1,1': 'bP' });
    const point = findTurningPoint([{ before, side: 'w', move: move(3, 2, 3, 3) }])!;
    expect(point.bestReason).toBe('mate');
    expect(point.best).toEqual(move(3, 2, 0, 2));
  });

  it('stays quiet when there was no real mistake', () => {
    const before = place({ '4,4': 'wK', '3,2': 'wQ', '0,4': 'bK', '1,2': 'bR', '1,0': 'bP' });
    expect(findTurningPoint([{ before, side: 'w', move: move(3, 2, 1, 2) }])).toBeNull();
  });

  it('names squares from the blue side', () => {
    expect(squareName(4, 0)).toBe('a1');
    expect(squareName(0, 4)).toBe('e5');
  });
});
