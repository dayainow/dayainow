import { buildStageBoard, getStage } from '../../campaign/stages';
import { place } from '../../engine/testing';
import { INITIAL_BOARD, getGameStatus, simulateMove } from '../../engine/chessEngine';
import { type TimelineStep, buildReviewDrill, buildFinishDrill, buildTimeline, findTurningPoint, finishPuzzle, matchesReviewPosition, matchedPractice, practiceReplay, replayedMove, squareName, tryDrillMove, tryFinish, winningMove } from '../review';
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

describe('one-move practice', () => {
  const cells = (from: number, to: number) => move(Math.floor(from / 5), from % 5, Math.floor(to / 5), to % 5);

  describe('comeback puzzle', () => {
    // 실전에서는 a3 폰으로 끝냈지만 c3 폰으로 같은 퀸을 잡아도 메이트다.
    const before = place({
      '0,1': 'bB', '0,2': 'bK', '0,4': 'bR',
      '1,0': 'bP', '1,1': 'bQ', '1,2': 'bP', '1,3': 'bP', '1,4': 'wB',
      '2,0': 'wP', '2,1': 'bN', '2,2': 'wP', '3,3': 'wP', '3,4': 'wP',
      '4,0': 'wN', '4,2': 'wQ', '4,3': 'wK', '4,4': 'wR',
    });

    it.each([[10, 12], [12, 10]])('accepts either pawn first (%i then %i) and never counts it twice', (first, second) => {
      const puzzle = finishPuzzle(before);
      const original = JSON.stringify(puzzle);
      const solved = tryFinish(puzzle, cells(first, 6))!;
      expect(solved.grade).toBe('solved');
      expect(solved.board.flat()[first]).toBeNull();
      expect(solved.puzzle.remaining).toEqual([cells(second, 6)]);
      const repeated = tryFinish(solved.puzzle, cells(first, 6))!;
      expect(repeated.grade).toBe('repeat');
      expect(repeated.puzzle.remaining).toEqual(solved.puzzle.remaining);
      const complete = tryFinish(repeated.puzzle, cells(second, 6))!;
      expect(complete.grade).toBe('solved');
      expect(complete.puzzle.remaining).toEqual([]);
      expect(tryFinish(complete.puzzle, cells(first, 6))).toBeNull();
      expect(JSON.stringify(puzzle)).toBe(original);
    });

    it('resumes from the exact missing move when both pawns can capture the same queen', () => {
      const puzzle = finishPuzzle(before, ['c3b4']);
      expect(puzzle.remaining).toEqual([cells(10, 6)]);
      expect(tryFinish(puzzle, cells(12, 6))?.grade).toBe('repeat');
      expect(tryFinish(puzzle, cells(10, 6))?.puzzle.remaining).toEqual([]);
    });

    it('rejects illegal moves and keeps every solution after a miss', () => {
      const puzzle = finishPuzzle(before);
      expect(tryFinish(puzzle, cells(10, 2))).toBeNull();
      expect(tryFinish(puzzle, cells(18, 13))).toMatchObject({ grade: 'miss', puzzle });
    });
  });

  describe('one move faster', () => {
    const stageOne = (finish = [[0, 1], [8, 3]]): TimelineStep[] => {
      let board = buildStageBoard(getStage(1)!);
      return [
        [18, 13], [4, 3], [17, 12], [3, 2], [13, 9], [2, 1],
        [23, 8], [1, 0], [22, 18], [0, 1], [8, 13], [1, 0], [13, 8], ...finish,
      ].map(([from, to], i) => {
        const before = board;
        const move = cells(from, to);
        board = simulateMove(before, move);
        return { before, move, side: i % 2 ? 'b' : 'w' };
      });
    };

    it('replays the actual final move even when two different pieces can mate', () => {
      const timeline = stageOne();
      const board = timeline[12].before;
      const history = timeline.slice(0, 13).map(({ before, side }) => ({ board: before, turn: side } as Snapshot));
      for (const lastMove of [cells(9, 4), cells(13, 3)]) {
        const status = getGameStatus('b', simulateMove(board, lastMove));
        expect(winningMove({ status, turn: 'b', history, lastMove })).toEqual({ before: board, move: lastMove });
        const solved = tryFinish(finishPuzzle(board), lastMove)!;
        expect(solved.grade).toBe('solved');
        expect(solved.board[lastMove.toR][lastMove.toC]).toBe('wQ');
      }
    });

    it('matches the actual turning point without needing the solution or the played move', () => {
      const timeline = stageOne();
      const drill = buildReviewDrill(timeline)!;
      const point = { before: drill.before, moveNumber: drill.moveNumber };
      const turn = timeline[drill.point.index];
      expect(matchesReviewPosition(point, turn.before, drill.moveNumber)).toBe(true);
      expect(matchesReviewPosition(point, turn.before, drill.moveNumber + 1)).toBe(false);
      const other = simulateMove(turn.before, turn.move);
      expect(matchesReviewPosition(point, other, drill.moveNumber)).toBe(false);
    });

    it('recognizes a familiar turn only when all pieces still match the solved position', () => {
      const before = stageOne()[12].before;
      const solved = { before, move: cells(9, 4), moveNumber: 7 };
      const replay = before.map(row => [...row]);
      expect(matchesReviewPosition(solved, replay, 7)).toBe(true);
      expect(matchesReviewPosition(solved, replay, 6)).toBe(false);
      expect(matchesReviewPosition(solved, replay, 8)).toBe(false);
      replay[4][0] = null;
      expect(matchesReviewPosition(solved, replay, 7)).toBe(false);
    });

    it('recognizes a practiced move through the reply and later turns without calling it a finish', () => {
      const line = stageOne();
      const practiced = { ...line[2], moveNumber: 2 };
      const gameAt = (n: number) => ({
        history: line.slice(0, n).map(({ before, side }, i) => ({
          board: before, turn: side, blueMoves: Math.ceil(i / 2), lastMove: line[i - 1]?.move ?? null,
        } as Snapshot)),
        lastMove: line[n - 1].move,
      });
      for (const n of [3, 4, 8]) expect(replayedMove(practiced, gameAt(n))).toBe('wP');
      expect(matchedPractice(practiced, null, 2, false)).toBeNull();
      expect(replayedMove(practiced, gameAt(2))).toBeNull();
      expect(replayedMove(practiced, { ...gameAt(3), lastMove: cells(16, 11) })).toBeNull();
      expect(replayedMove({ ...practiced, moveNumber: 3 }, gameAt(4))).toBeNull();
      expect(replayedMove({ ...practiced, before: line[0].before }, gameAt(4))).toBeNull();
      expect(replayedMove(undefined, gameAt(4))).toBeNull();
    });

    it('keeps the practiced position before the reply separate from the winning move', () => {
      const line = stageOne();
      const practiced = { ...line[2], moveNumber: 2 };
      const history = line.map(({ before, side }, i) => ({
        board: before, turn: side, blueMoves: Math.ceil(i / 2), lastMove: line[i - 1]?.move ?? null,
      } as Snapshot));
      const game = { history, status: 'checkmate', turn: 'b', lastMove: line[line.length - 1].move } as const;
      const scene = practiceReplay(practiced, game, false)!;
      expect(scene).toEqual({ before: line[2].before, move: line[2].move, after: line[3].before, moveNumber: 2 });
      expect(scene.after).toBe(history[3].board);
      expect(practiceReplay(practiced, game, true)).toBeUndefined();
      expect(practiceReplay(practiced, { ...game, status: 'playing' }, false)).toBeUndefined();
      expect(practiceReplay({ ...practiced, move: cells(16, 11) }, game, false)).toBeUndefined();
      expect(practiceReplay({ ...practiced, before: line[0].before }, game, false)).toBeUndefined();
      expect(practiceReplay({ ...line[line.length - 1], moveNumber: 8 }, game, false)).toBeUndefined();
    });

    it('recognizes only the mate the player practiced, using the piece before promotion', () => {
      const before = stageOne()[12].before;
      const solved = { before, move: cells(9, 4), moveNumber: 7 };
      const actual = { before: before.map(row => [...row]), move: cells(9, 4) };
      expect(matchedPractice(solved, actual, 7, false)).toBe('wP');
      const alternate = { before, move: cells(13, 3) };
      expect(matchedPractice(solved, alternate, 7, false)).toBeNull();
      expect(matchedPractice({ ...alternate, moveNumber: 7 }, alternate, 7, false)).toBe('wQ');
      expect(matchedPractice(solved, actual, 7, true)).toBeNull();
      expect(matchedPractice(solved, actual, 8, false)).toBeNull();
      expect(matchedPractice(undefined, actual, 7, false)).toBeNull();
      expect(matchedPractice(solved, null, 7, false)).toBeNull();
      actual.before[4][0] = null;
      expect(matchedPractice(solved, actual, 7, false)).toBeNull();
    });

    it('does not offer a replay after reset, a draw, a loss or an incomplete history', () => {
      const game: Parameters<typeof winningMove>[0] = {
        turn: 'b', status: 'checkmate', history: [{ board: INITIAL_BOARD, turn: 'w' } as Snapshot], lastMove: cells(15, 10),
      };
      expect(winningMove({ ...game, status: 'playing' })).toBeNull();
      expect(winningMove({ ...game, status: 'draw' })).toBeNull();
      expect(winningMove({ ...game, turn: 'w' })).toBeNull();
      expect(winningMove({ ...game, history: [] })).toBeNull();
      expect(winningMove({ ...game, lastMove: null })).toBeNull();
    });

    it.each(['star', 'record'] as const)('uses the target turn and accepts both mates for %s', kind => {
      const timeline = stageOne();
      const original = JSON.stringify(timeline);
      const drill = buildFinishDrill(timeline, 7, kind)!;
      expect(drill).toMatchObject({
        kind, moveNumber: 7, movesSaved: 1, before: timeline[12].before,
        point: { index: 12, played: cells(13, 8), playedReason: 'worse', bestReason: 'mate' },
      });
      expect(drill.point.threat).toBeUndefined();
      const mates = [cells(9, 4), cells(13, 3)];
      expect(mates).toContainEqual(drill.point.best);
      for (const candidate of mates) {
        const attempt = tryDrillMove(drill, candidate)!;
        expect(attempt).toMatchObject({
          grade: 'solved', allowsMate: false,
          comparison: { original: timeline[13].before, effect: { kind: 'mate' }, saved: false },
        });
        expect(getGameStatus('b', attempt.board)).toBe('checkmate');
      }
      expect(tryDrillMove(drill, drill.point.played)?.grade).toBe('miss');
      expect(tryDrillMove(drill, cells(12, 6))?.grade).toBe('miss'); // 체크 후 다음 수에 강제 메이트
      expect(tryDrillMove(drill, cells(0, 1))).toBeNull();
      expect(tryDrillMove(drill, cells(13, 0))).toBeNull();
      expect(JSON.stringify(timeline)).toBe(original);
    });

    it('replays a missed record on the target turn even after two more moves, without widening star practice', () => {
      const timeline = stageOne([[5, 10], [8, 7], [0, 5], [7, 6]]);
      const drill = buildFinishDrill(timeline, 7, 'record')!;
      expect(drill).toMatchObject({
        kind: 'record', moveNumber: 7, movesSaved: 2, before: timeline[12].before,
        point: { index: 12, played: cells(13, 8) },
      });
      expect(tryDrillMove(drill, cells(9, 4))?.grade).toBe('solved');
      expect(tryDrillMove(drill, cells(13, 3))?.grade).toBe('solved');
      expect(tryDrillMove(drill, drill.point.played)?.grade).toBe('miss');
      expect(buildFinishDrill(timeline, 7, 'star')).toBeNull();
      expect(buildFinishDrill(timeline.slice(0, -1), 7, 'record')).toBeNull();
      expect(buildFinishDrill(timeline.slice(0, -2), 7, 'record')).toBeNull();
      timeline[15].before = timeline[13].before;
      expect(buildFinishDrill(timeline, 7, 'record')).toBeNull();
    });

    it('keeps the chosen record turn when several earlier turns could end the game', () => {
      const timeline = stageOne();
      expect(buildFinishDrill(timeline, 3, 'record')).toBeNull();
      for (const target of [4, 5, 6]) {
        expect(buildFinishDrill(timeline, target, 'record')).toMatchObject({
          moveNumber: target, movesSaved: 8 - target, before: timeline[2 * (target - 1)].before,
        });
        expect(buildFinishDrill(timeline, target, 'star')).toBeNull();
      }
    });

    it.each(['star', 'record'] as const)('requires a completed win after the %s target', kind => {
      const timeline = stageOne();
      for (const par of [1, 7.5, 8, 9]) expect(buildFinishDrill(timeline, par, kind)).toBeNull();
      expect(buildFinishDrill([], 0, kind)).toBeNull();
      expect(buildFinishDrill(stageOne([[0, 1], [8, 13]]), 7, kind)).toBeNull(); // 아직 진행 중
      expect(buildFinishDrill(stageOne([[0, 1], [8, 0]]), 7, kind)).toBeNull(); // 불법 수
      const wrongTurn = stageOne();
      wrongTurn[14].side = 'b';
      expect(buildFinishDrill(wrongTurn, 7, kind)).toBeNull();
      const disconnected = stageOne();
      disconnected[13].before = timeline[12].before;
      expect(buildFinishDrill(disconnected, 7, kind)).toBeNull();
    });

    it.each(['star', 'record'] as const)('skips earlier mates outside the %s target turn', kind => {
      const timeline = stageOne([[5, 10], [8, 7], [0, 5], [7, 6]]);
      const last = timeline[16];
      expect(getGameStatus('b', simulateMove(last.before, last.move))).toBe('checkmate');
      expect(buildFinishDrill(timeline, 8, kind)).toBeNull();
    });
  });

  it.each([
    { shuffle: false, moves: [[15, 10], [6, 10], [16, 11], [7, 11], [22, 16], [10, 16], [23, 22], [16, 22]], best: cells(20, 10) },
    { shuffle: true, moves: [[16, 11], [7, 11], [17, 12], [8, 12], [20, 17], [11, 17], [18, 12], [3, 23]], best: cells(23, 17) },
  ])('uses the actual league position for practice (shuffle=$shuffle)', ({ shuffle, moves, best }) => {
    let board = buildStageBoard(getStage(5)!, shuffle, () => 0.9);
    const timeline: TimelineStep[] = moves.map(([from, to], i) => {
      const before = board;
      const move = cells(from, to);
      board = simulateMove(before, move);
      return { before, move, side: i % 2 ? 'b' : 'w' };
    });
    const drill = buildReviewDrill(timeline)!;
    expect(drill).toMatchObject({ moveNumber: 4, point: { index: 6, best, playedReason: 'mated' } });
    // 셔플에서 메이트가 두 가지여도 실전에서 들어온 퀸의 공격을 가리킨다.
    expect(drill.point.threat).toEqual(timeline[7].move);
    const miss = tryDrillMove(drill, timeline[6].move)!;
    expect(miss).toMatchObject({ grade: 'miss', allowsMate: true });
    expect(miss.comparison).toBeUndefined();
    const solved = tryDrillMove(drill, best)!;
    expect(solved.grade).toBe('solved');
    expect(solved.comparison).toEqual({
      original: timeline[7].before, saved: true,
      effect: shuffle ? { kind: 'capture', piece: 'bP' } : { kind: 'pawnStop', r: 4, c: 2 },
    });
    expect(solved.board).not.toEqual(solved.comparison?.original);
    expect(getGameStatus('w', board)).toBe('checkmate');
  });

  it('replays the decisive blue turn without changing the finished game or an earlier attempt', () => {
    let board = INITIAL_BOARD;
    const timeline: TimelineStep[] = [[17, 12], [6, 12], [23, 17], [12, 16], [17, 13], [16, 22]].map(([from, to], i) => {
      const before = board;
      const move = cells(from, to);
      board = simulateMove(before, move);
      return { before, side: i % 2 === 0 ? 'w' : 'b', move };
    });
    const original = JSON.stringify(timeline);
    const drill = buildReviewDrill(timeline)!;
    expect(drill.moveNumber).toBe(3);
    expect(drill.point).toMatchObject({ index: 4, best: cells(17, 16), playedReason: 'mated' });
    const miss = tryDrillMove(drill, cells(17, 13))!;
    expect(miss.grade).toBe('miss');
    const closer = tryDrillMove(drill, cells(22, 16))!;
    expect(closer).toMatchObject({ grade: 'closer', allowsMate: false });
    expect(closer.comparison).toBeUndefined();
    const solved = tryDrillMove(drill, cells(17, 16))!;
    expect(solved.grade).toBe('solved');
    expect(solved.board[3][1]).toBe('wQ');
    expect(miss.board[3][1]).toBe('bP');
    expect(JSON.stringify(timeline)).toBe(original);
    expect(getGameStatus('w', board)).toBe('checkmate');
  });

  it('accepts every equal best move, including a different piece or target', () => {
    const before = simulateMove(simulateMove(INITIAL_BOARD, cells(15, 10)), cells(1, 12));
    const drill = buildReviewDrill([{ before, side: 'w', move: cells(20, 15) }])!;
    expect(drill.point.bestCaptured).toBe('bN');
    expect(tryDrillMove(drill, cells(10, 6))?.comparison).toMatchObject({
      effect: { kind: 'capture', piece: 'bP' }, saved: false,
    });
    for (const candidate of [cells(16, 12), cells(18, 12), cells(10, 6)]) {
      expect(tryDrillMove(drill, candidate)?.grade).toBe('solved');
    }
    expect(tryDrillMove(drill, cells(21, 12))?.grade).toBe('closer');
    expect(tryDrillMove(drill, cells(12, 19))).toBeNull(); // 레드 차례가 아님
    expect(tryDrillMove(drill, cells(20, 3))).toBeNull(); // 룩으로 대각선 이동
  });

  it('distinguishes promotion from an equally strong quiet move', () => {
    const before = place({ '4,4': 'wK', '0,4': 'bK', '1,0': 'wP', '1,4': 'bP' });
    const drill = buildReviewDrill([{ before, side: 'w', move: cells(24, 18) }])!;
    expect(drill.point.threat).toBeUndefined();
    expect(tryDrillMove(drill, cells(5, 0))?.comparison?.effect.kind).toBe('promotion');
    expect(tryDrillMove(drill, cells(24, 19))?.comparison?.effect.kind).toBe('quiet');
  });

  it('shows the threatened queen and distinguishes check from capture', () => {
    const before = place({ '4,4': 'wK', '3,2': 'wQ', '0,4': 'bK', '1,2': 'bR', '1,0': 'bP' });
    const drill = buildReviewDrill([{ before, side: 'w', move: cells(17, 12) }])!;
    expect(drill.point).toMatchObject({ playedLost: 'wQ', threat: cells(7, 12) });
    expect(tryDrillMove(drill, cells(17, 19))?.comparison?.effect.kind).toBe('check');
    expect(tryDrillMove(drill, cells(17, 7))?.comparison?.effect).toEqual({ kind: 'capture', piece: 'bR' });
  });

  it('accepts an immediate mate and skips positions without a clear mistake', () => {
    const before = place({ '4,4': 'wK', '3,2': 'wR', '0,0': 'bK', '1,0': 'bP', '1,1': 'bP' });
    const drill = buildReviewDrill([{ before, side: 'w', move: cells(17, 18) }])!;
    const win = tryDrillMove(drill, cells(17, 2))!;
    expect(drill.point.bestReason).toBe('mate');
    expect(tryDrillMove(drill, drill.point.played)?.comparison).toBeUndefined();
    expect(win.grade).toBe('solved');
    expect(win.comparison?.effect.kind).toBe('mate');
    expect(getGameStatus('b', win.board)).toBe('checkmate');
    expect(buildReviewDrill([{ before, side: 'w', move: win.move }])).toBeNull();
    expect(buildReviewDrill([])).toBeNull();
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
