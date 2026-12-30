import { type Move, BOARD_SIZE, PIECE_VALUES, getAllLegalMoves, isInCheck, simulateMove } from './chessEngine';
import { chooseRivalMove, type RivalStyle } from './rivalStyle';

// 체크메이트 점수: 기물 점수 합보다 충분히 크게
export const MATE_SCORE = 100000;

export type Difficulty = 'easy' | 'normal' | 'hard';

// 난이도별 탐색 깊이 (흑/백 합쳐서 몇 수 앞까지 읽는지)
export const DIFFICULTY_DEPTH: Record<Difficulty, number> = {
  easy: 1,   // 지금 당장 잡을 수 있는 기물만 봄
  normal: 2, // 내 수 + 상대의 바로 다음 수까지
  hard: 4,   // 서로 두 번씩 주고받는 것까지
};

// 비싼 기물을 잡는 수부터 탐색하면 Alpha-Beta 가지치기가 잘 됨
const orderMoves = (board: (string | null)[][], moves: Move[]): Move[] => {
  const captureValue = (m: Move) => {
    const target = board[m.toR][m.toC];
    return target ? PIECE_VALUES[target.charAt(1)] : 0;
  };
  return moves.sort((a, b) => captureValue(b) - captureValue(a));
};

// 현재 보드의 점수를 평가 (흑(b)의 관점에서 평가: 높을수록 흑에게 유리). noise면 매번 똑같이 두지 않게 살짝 흔듦
const evaluateBoard = (board: (string | null)[][], noise: (() => number) | null): number => {
  let score = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const piece = board[r][c];
      if (piece) {
        const color = piece.charAt(0);
        const type = piece.charAt(1);
        const value = PIECE_VALUES[type] || 0;
        
        if (color === 'b') {
          score += value;
        } else {
          score -= value;
        }
      }
    }
  }
  // 약간의 랜덤성을 부여하여 AI가 매번 똑같이 두지 않게 함 (-1 ~ 1 사이 점수 흔들기)
  if (noise) score += noise() * 2 - 1;
  return score;
};

// Minimax + Alpha-Beta (5x5 보드라 Depth 4까지도 모바일에서 지연 없음)
export const getBestMove = (
  board: (string | null)[][], depth: number = DIFFICULTY_DEPTH.normal, style?: RivalStyle, random = Math.random
): Move | null => {
  const possibleMoves = orderMoves(board, getAllLegalMoves('b', board));

  if (possibleMoves.length === 0) return null;

  const best: Move[] = [];
  let bestScore = -Infinity;

  for (const move of possibleMoves) {
    const newBoard = simulateMove(board, move);
    // 성향이 있으면 정수 점수로 동점을 가린다. alpha에서 잘린 상한을 진짜 동점으로
    // 오인하지 않도록 현재 최고점보다 1 낮은 점수까지만 가지치기한다.
    const alpha = style ? bestScore - 1 : bestScore;
    const score = minimax(newBoard, depth - 1, false, alpha, Infinity, style ? null : random);
    if (score > bestScore) {
      bestScore = score;
      best.length = 0;
    }
    if (score === bestScore) best.push(move);
  }

  return style ? chooseRivalMove(board, best, style, random) : best[0];
};

// AI 성향: 탐색 깊이 + 가끔 실수하는 확률 (깊이만으로는 단계가 너무 크게 나뉘어서 난이도를 세밀하게 조절)
export type AiPolicy = { depth: number; blunder?: number; style?: RivalStyle };

// blunder 확률로 아무 합법 수나 둠 (사람처럼 가끔 실수), 아니면 최선의 수
export const pickAiMove = (
  board: (string | null)[][],
  { depth, blunder = 0, style }: AiPolicy,
  random: () => number = Math.random
): Move | null => {
  if (blunder > 0 && random() < blunder) {
    const moves = getAllLegalMoves('b', board);
    return moves.length > 0 ? moves[Math.floor(random() * moves.length)] : null;
  }
  return getBestMove(board, depth, style, random);
};

const minimax = (board: (string | null)[][], depth: number, isMaximizingPlayer: boolean, alpha: number, beta: number, noise: (() => number) | null): number => {
  if (depth === 0) {
    // 수읽기 끝에서도 체크메이트는 확인 (체크일 때만 비싼 합법 수 검사)
    const toMove = isMaximizingPlayer ? 'b' : 'w';
    if (isInCheck(toMove, board) && getAllLegalMoves(toMove, board).length === 0) {
      return isMaximizingPlayer ? -MATE_SCORE : MATE_SCORE;
    }
    return evaluateBoard(board, noise);
  }

  if (isMaximizingPlayer) { // 흑(b)의 턴 (점수 극대화)
    const moves = orderMoves(board, getAllLegalMoves('b', board));
    // 둘 곳이 없으면: 체크면 흑 패배(체크메이트), 아니면 무승부(스테일메이트)
    // depth를 더해서 더 빨리 끝나는 메이트를 더 크게 평가
    if (moves.length === 0) return isInCheck('b', board) ? -(MATE_SCORE + depth) : 0;

    let maxEval = -Infinity;
    for (const move of moves) {
      const evalScore = minimax(simulateMove(board, move), depth - 1, false, alpha, beta, noise);
      maxEval = Math.max(maxEval, evalScore);
      alpha = Math.max(alpha, evalScore);
      if (beta <= alpha) break; // Alpha-Beta Pruning
    }
    return maxEval;
  } else { // 백(w)의 턴 (점수 최소화)
    const moves = orderMoves(board, getAllLegalMoves('w', board));
    if (moves.length === 0) return isInCheck('w', board) ? MATE_SCORE + depth : 0;

    let minEval = Infinity;
    for (const move of moves) {
      const evalScore = minimax(simulateMove(board, move), depth - 1, true, alpha, beta, noise);
      minEval = Math.min(minEval, evalScore);
      beta = Math.min(beta, evalScore);
      if (beta <= alpha) break; // Alpha-Beta Pruning
    }
    return minEval;
  }
};

// 복기용 점수: side가 move를 둔 뒤 depth수까지 읽은 결과 (side에게 유리할수록 큼, 흔들기 없음)
export const scoreAfterMove = (board: (string | null)[][], move: Move, side: 'w' | 'b', depth: number): number => {
  const next = simulateMove(board, move);
  // 다음은 상대 차례. minimax 점수는 흑 관점이라 백이면 뒤집음
  const blackScore = minimax(next, depth - 1, side === 'w', -Infinity, Infinity, null);
  return side === 'b' ? blackScore : -blackScore;
};

// side의 최선의 수와 그 점수 (둘 곳이 없으면 null)
export const bestMoveFor = (board: (string | null)[][], side: 'w' | 'b', depth: number): { move: Move; score: number } | null => {
  let best: { move: Move; score: number } | null = null;
  for (const move of orderMoves(board, getAllLegalMoves(side, board))) {
    const score = scoreAfterMove(board, move, side, depth);
    if (!best || score > best.score) best = { move, score };
  }
  return best;
};
