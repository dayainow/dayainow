import { evaluateEnding, MOVE_LIMIT, type DrawReason } from './endings';
import { useEffect, useState } from 'react';
import { type AiPolicy, pickAiMove } from '../engine/chessAI';
import { type GameStatus, type Move, BOARD_SIZE, INITIAL_BOARD, findKing, getGameStatus, simulateMove } from '../engine/chessEngine';

type Board = (string | null)[][];
type Side = 'w' | 'b';

export type GameResult = {
  status: GameStatus;
  drawReason?: DrawReason;
  winner: Side | null;
  blueMoves: number; // 블루(사용자)가 둔 수
};

const isFinished = (status: GameStatus) => status === 'checkmate' || status === 'stalemate' || status === 'draw';

// 무르기를 위해 매 수 직전의 상태를 저장
export type Snapshot = {
  board: Board;
  turn: Side;
  status: GameStatus;
  lastMove: Move | null;
  lastMover: string | null;
  lastCaptured: string | null;
  lastPromoted: boolean;
  blueMoves: number;
};

export type ReviewStart = { position: Snapshot; history: Snapshot[] };

// 무르기 뒤 다른 수를 둬도 처음 고른 승부처를 되살린다. 현재 판은 반복 횟수에 한 번만 센다.
export function reviewStartAt(history: Snapshot[], index: number): ReviewStart | null {
  const position = history[index];
  if (position?.turn !== 'w' || isFinished(position.status)) return null;
  return { position, history: history.slice(0, index) };
}

// 무르기로 돌아갈 기록 위치. AI 대전에서는 내 차례(블루)가 될 때까지 거슬러 올라감 (AI 수 + 내 수)
export const undoTargetIndex = (history: Snapshot[], vsAi: boolean): number | null => {
  if (history.length === 0) return null;
  let i = history.length - 1;
  if (vsAi) while (i > 0 && history[i].turn !== 'w') i--;
  return i;
};

// 한 판의 상태 관리. ai가 있으면 레드(b)는 AI가 둠
export const useChessGame = ({ initialBoard = INITIAL_BOARD, ai }: { initialBoard?: Board; ai: AiPolicy | null }) => {
  const [board, setBoard] = useState<Board>(initialBoard);
  const [turn, setTurn] = useState<Side>('w');
  const [status, setStatus] = useState<GameStatus>(() => getGameStatus('w', initialBoard));
  const [lastMove, setLastMove] = useState<Move | null>(null);
  const [lastMover, setLastMover] = useState<string | null>(null); // 마지막에 움직인 기물 (승급 전 모습, 실황 대사용)
  const [lastCaptured, setLastCaptured] = useState<string | null>(null); // 마지막 수로 잡힌 기물
  const [lastPromoted, setLastPromoted] = useState(false); // 마지막 수가 폰 → 퀸 진화였는지
  const [blueMoves, setBlueMoves] = useState(0);
  // 결과 모달 내용. 다시 시작해도 모달이 닫히는 동안 내용이 바뀌지 않도록 초기화하지 않음
  const [result, setResult] = useState<GameResult | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);

  const ending = evaluateEnding(history, { board, turn });
  const isGameOver = isFinished(status);
  const checkedKing = status === 'check' || status === 'checkmate' ? findKing(turn, board) : null;
  const canPlayerMove = !isGameOver && (ai === null || turn === 'w');
  const canUndo = !isGameOver && history.length > 0;

  const move = (m: Move) => {
    if (isGameOver) return;
    setHistory(h => [...h, { board, turn, status, lastMove, lastMover, lastCaptured, lastPromoted, blueMoves }]);
    const mover = board[m.fromR][m.fromC];
    const nextBoard = simulateMove(board, m);
    const nextTurn: Side = turn === 'w' ? 'b' : 'w';
    const nextEnding = evaluateEnding([...history, { board, turn }], { board: nextBoard, turn: nextTurn });
    const nextStatus = nextEnding.status;
    const nextBlueMoves = turn === 'w' ? blueMoves + 1 : blueMoves;

    setBoard(nextBoard);
    setTurn(nextTurn);
    setStatus(nextStatus);
    setLastMove(m);
    setLastMover(mover);
    setLastCaptured(board[m.toR][m.toC]);
    setLastPromoted(mover?.[1] === 'P' && (m.toR === 0 || m.toR === BOARD_SIZE - 1));
    setBlueMoves(nextBlueMoves);
    if (isFinished(nextStatus)) {
      // 체크메이트면 방금 둔 쪽이 승리
      setResult({ status: nextStatus, drawReason: nextEnding.reason, winner: nextStatus === 'checkmate' ? turn : null, blueMoves: nextBlueMoves });
    }
  };

  // AI 차례면 약간 뜸을 들인 뒤 둠
  useEffect(() => {
    if (ai === null || turn !== 'b' || isGameOver) return;
    const timer = setTimeout(() => {
      const best = pickAiMove(board, ai);
      if (best) move(best);
    }, 600);
    return () => clearTimeout(timer);
  }, [board, turn, ai?.depth, ai?.blunder, ai?.style, isGameOver]);

  const restore = (snapshot: Snapshot, previous: Snapshot[]) => {
    setBoard(snapshot.board);
    setTurn(snapshot.turn);
    setStatus(snapshot.status);
    setLastMove(snapshot.lastMove);
    setLastMover(snapshot.lastMover);
    setLastCaptured(snapshot.lastCaptured);
    setLastPromoted(snapshot.lastPromoted);
    setBlueMoves(snapshot.blueMoves);
    setHistory(previous);
  };

  const undo = () => {
    const index = undoTargetIndex(history, ai !== null);
    if (index !== null && !isGameOver) restore(history[index], history.slice(0, index));
  };

  // 복기에서 고른 내 차례로 돌아간다. 이전 반복 횟수와 수 제한도 그 시점으로 복구한다.
  const retryFrom = (start: ReviewStart) => {
    if (!isGameOver || result?.winner === 'w' || start.position.turn !== 'w') return false;
    restore(start.position, start.history);
    setResult(null);
    return true;
  };

  const reset = (nextBoard: Board = initialBoard) => {
    setBoard(nextBoard);
    setTurn('w');
    setStatus(getGameStatus('w', nextBoard));
    setLastMove(null);
    setLastMover(null);
    setLastCaptured(null);
    setLastPromoted(false);
    setBlueMoves(0);
    setHistory([]);
  };

  return {
    board,
    turn,
    status,
    lastMove,
    lastMover,
    lastCaptured,
    lastPromoted,
    checkedKing,
    isGameOver,
    canPlayerMove,
    canUndo,
    blueMoves,
    drawRemaining: ending.remaining,
    drawCanReset: ending.remaining < MOVE_LIMIT - history.length,
    result,
    history, // 매 수 직전 상태 (복기용)
    move,
    undo,
    retryFrom,
    reset,
  };
};
