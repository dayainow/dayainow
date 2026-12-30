import { getStage, validMoves } from '../campaign/stages';
import { BOARD_SIZE, getLegalMovesForPiece, isInCheck, simulateMove, type Move } from '../engine/chessEngine';
import { isCheckmated } from '../engine/mateSolver';
import { isShuffleOrder } from '../engine/shuffle';
import { finishKey, finishPuzzle } from '../game/review';
import { decodeBoard, encodeBoard } from './codec';

export const HIGHLIGHT_LIMIT = 12;
export type Highlight = {
  stageId: number; shuffle: boolean; position: string; from: number; to: number; found?: string[];
  openingOrder?: string; // 셔플 시작 당시 블루 뒷줄. 예전 장면에는 없다.
  setupBest?: number; // 같은 상대와 같은 셔플 배치에서 도움 없이 이긴 최단 수
};
export type Finish = { before: ReturnType<typeof decodeBoard>; move: Move };

export function unpackHighlight({ position, from, to }: Highlight): Finish {
  return {
    before: decodeBoard(position),
    move: { fromR: Math.floor(from / BOARD_SIZE), fromC: from % BOARD_SIZE,
      toR: Math.floor(to / BOARD_SIZE), toC: to % BOARD_SIZE },
  };
}

const isCell = (n: unknown): n is number =>
  typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < BOARD_SIZE * BOARD_SIZE;

// 한 장이 손상돼도 나머지 퍼즐과 대국 기록은 남긴다. 저장된 수로 실제 메이트가 되는지도 확인한다.
function readHighlight(value: unknown): Highlight | null {
  if (!value || typeof value !== 'object') return null;
  const { stageId, shuffle, position, from, to, found, openingOrder, setupBest } = value as Partial<Highlight>;
  if (typeof stageId !== 'number' || !getStage(stageId) || typeof shuffle !== 'boolean' ||
      typeof position !== 'string' || position.length !== BOARD_SIZE * BOARD_SIZE || /[^prnbqkPRNBQK.]/.test(position) ||
      position.split('k').length !== 2 || position.split('K').length !== 2 || !isCell(from) || !isCell(to)) return null;
  const item: Highlight = { stageId, shuffle, position, from, to };
  if (shuffle && isShuffleOrder(openingOrder)) {
    item.openingOrder = openingOrder;
    if (validMoves(setupBest)) item.setupBest = setupBest;
  }
  const { before, move } = unpackHighlight(item);
  if (before[move.fromR][move.fromC]?.[0] !== 'w' || isInCheck('b', before) ||
      !getLegalMovesForPiece(move.fromR, move.fromC, before).some(s => s.r === move.toR && s.c === move.toC) ||
      !isCheckmated('b', simulateMove(before, move))) return null;
  if (Array.isArray(found) && found.length) {
    const valid = finishPuzzle(before).answers.map(finishKey).filter(key => found.includes(key));
    if (valid.length) return { ...item, found: valid };
  }
  return item;
}

export function readHighlights(saved: unknown): Highlight[] {
  const list: Highlight[] = [];
  if (!Array.isArray(saved)) return list;
  for (const raw of saved) {
    const item = readHighlight(raw);
    if (item && !list.some(old => old.position === item.position)) list.push(item);
    if (list.length === HIGHLIGHT_LIMIT) break;
  }
  return list;
}

export function saveHighlight(list: Highlight[], stageId: number, shuffle: boolean, { before, move }: Finish, openingOrder?: string) {
  const item = readHighlight({ stageId, shuffle, openingOrder, position: encodeBoard(before),
    from: move.fromR * BOARD_SIZE + move.fromC, to: move.toR * BOARD_SIZE + move.toC });
  if (!item) return list;
  const old = list.find(previous => previous.position === item.position);
  if (old?.found) item.found = old.found;
  return [item, ...list.filter(old => old.position !== item.position)].slice(0, HIGHLIGHT_LIMIT);
}

// 퍼즐의 마지막 장면은 실전 시작판으로 쓰지 않는다. 클리어한 상대에게만 다시 도전한다.
export function canRematchHighlight(item: Highlight, campaign: Record<string, number>) {
  const stars = campaign[item.stageId];
  return !!item.found?.length && Number.isInteger(stars) && stars >= 1 && stars <= 3;
}

export function shuffleBest(items: Highlight[], stageId: number, order: string) {
  let best: number | undefined;
  for (const item of items) {
    if (item.stageId === stageId && item.shuffle && item.openingOrder === order &&
        item.setupBest !== undefined && item.setupBest < (best ?? Infinity)) best = item.setupBest;
  }
  return best;
}

// 같은 시작판의 다른 결승 장면도 최단 수를 공유한다. 목록에서 밀려난 배치는 따로 쌓지 않는다.
export function saveShuffleBest(items: Highlight[], stageId: number, order: string, best: number) {
  return items.map(item => item.stageId === stageId && item.shuffle && item.openingOrder === order
    ? { ...item, setupBest: best } : item);
}

// 이미 네 수 이내면 무리하게 더 짧은 메이트를 요구하지 않고 같은 기록에 도전한다.
export const rematchTarget = (best: number) => best > 4 ? best - 1 : best;

// 목표와 정확히 한 수 차이일 때만 같은 시작판으로 곧장 다시 도전한다.
export function closeRematchTarget(best: number | undefined, moves: number, helped: boolean) {
  if (helped || !validMoves(best)) return undefined;
  const target = rematchTarget(best);
  return moves === target + 1 ? target : undefined;
}

export function addHighlightAnswer(item: Highlight, key: string): Highlight {
  if (item.found?.includes(key)) return item;
  const { remaining } = finishPuzzle(decodeBoard(item.position), item.found);
  if (!remaining.some(move => finishKey(move) === key)) return item;
  return { ...item, found: [...(item.found ?? []), key] };
}

export function highlightStatus(item: Highlight) {
  const found = item.found?.length ?? 0;
  const total = found ? finishPuzzle(decodeBoard(item.position)).answers.length : 0;
  return { found, total, done: found > 0 && total === found };
}

// 목록 순서를 유지하면서 끝까지 갔으면 앞쪽에 남은 퍼즐도 이어서 푼다.
export function nextUnfinished(statuses: { done: boolean }[], index: number): number | undefined {
  for (let offset = 1; offset < statuses.length; offset++) {
    const next = (index + offset) % statuses.length;
    if (!statuses[next].done) return next;
  }
}
