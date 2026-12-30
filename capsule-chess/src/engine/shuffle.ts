import { BOARD_SIZE, INITIAL_BOARD } from './chessEngine';

type Board = (string | null)[][];

const BACK_RANK = ['R', 'N', 'B', 'Q', 'K'];

// 폰과 상대편은 배치 규칙으로 복원하므로 블루 뒷줄의 다섯 글자만 보관한다.
export const backRankOrder = (board: Board) => board[BOARD_SIZE - 1].map(p => p?.[1]).join('');
export const isShuffleOrder = (value: unknown): value is string =>
  typeof value === 'string' && value.length === BACK_RANK.length &&
  value !== BACK_RANK.join('') && BACK_RANK.every(type => value.includes(type));

const arrange = (order: string[]): Board => INITIAL_BOARD.map((row, r) =>
  r === 0 ? order.map(type => `b${type}`) : r === BOARD_SIZE - 1 ? order.map(type => `w${type}`) : [...row]
);

export const restoreShuffle = (order: unknown) => isShuffleOrder(order) ? arrange([...order]) : null;

// 캡슐 셔플: 맨 뒷줄 기물 순서를 섞어 블루·레드 양쪽에 똑같이 놓음 (서로 마주 보는 같은 배치라 공정)
// 폰 줄이 가로막고 있어서 첫 수에 바로 잡히는 기물은 없음. 기본 배치가 나오면 다시 섞지 않고 앞의 둘을 바꿈
export const shuffledBoard = (random: () => number = Math.random, previous?: Board): Board => {
  const order = [...BACK_RANK];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.join('') === BACK_RANK.join('')) [order[0], order[1]] = [order[1], order[0]];
  // '다시 섞기'는 직전 배치도 피한다. 첫 칸에 룩이 오지 않는 쪽과 바꾸면 기본 배치도 되지 않는다.
  if (previous && order.every((piece, i) => previous[BOARD_SIZE - 1][i] === 'w' + piece)) {
    const swap = order[1] === BACK_RANK[0] ? 2 : 1;
    [order[0], order[swap]] = [order[swap], order[0]];
  }
  return arrange(order);
};

// 기본 배치인지 (셔플 표시용)
export const isStandardStart = (board: Board): boolean => backRankOrder(board) === BACK_RANK.join('');
