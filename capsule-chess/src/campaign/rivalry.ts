import { isShuffleOrder } from '../engine/shuffle';
import type { Strings } from '../i18n';
import { hasGoldBadge, STAGES_PER_CAPSULE } from './league';
import { STAGES, type Stage } from './stages';

export type LeagueOutcome = 'win' | 'lose' | 'draw';
export type RivalRecord = {
  wins: number;
  draws: number;
  losses: number;
  streak: number;
  last: LeagueOutcome;
  shuffle: boolean;
  crowned?: true;
  // 직전 셔플의 결과에 해당하는 배치 한 개만 남긴다.
  lostOrder?: string;
  drawnOrder?: string;
  crownOrder?: string;
};

export const CROWN_STREAK = 3;

// 예전 기록은 현재 연승으로만 판정한다. 총 승수만으로 과거 연승을 추측하지 않는다.
export function hasCrown(record?: RivalRecord): boolean {
  if (!record || record.wins < CROWN_STREAK) return false;
  return record.streak >= CROWN_STREAK ||
    (record.crowned === true && record.wins - record.streak >= CROWN_STREAK);
}

// 이미 왕관을 받은 상대의 새 연승은 전적에만 남긴다.
export function crownProgress(record?: RivalRecord): number {
  return record?.last === 'win' && !hasCrown(record) ? record.streak : 0;
}

export function crownChance(record?: RivalRecord): boolean {
  return crownProgress(record) === CROWN_STREAK - 1;
}

// 일반전에서 별 셋으로 설욕하며 승패가 같아졌을 때만 같은 상대가 한 판 더 청한다.
export function levelRematch(s: Strings, stage: Stage, before: RivalRecord | undefined, after: RivalRecord | undefined, stars: number) {
  if (stars !== 3 || before?.last !== 'lose' || after?.last !== 'win' || after.shuffle ||
    after.wins !== after.losses || after.wins !== before.wins + 1 || after.losses !== before.losses) return null;
  return { label: s.rivalry.levelMatch(after.wins), line: s.rivalry.levelLines[stage.ai.style] };
}

// 패배·무승부의 시작판으로 이긴 뒤, 같은 판을 직접 선택한 경우에만 2연승 뒤에도 이어 간다.
export function canContinueCrownSetup(before: RivalRecord | undefined, after: RivalRecord | undefined,
  order: string, continuedOrder?: string): boolean {
  if (!before?.shuffle || !after?.shuffle || !isShuffleOrder(order)) return false;
  if (crownChance(after)) return before.last === 'win' && continuedOrder === order;
  if (crownProgress(after) !== 1) return false;
  return (before.last === 'lose' && before.lostOrder === order) ||
    (before.last === 'draw' && before.drawnOrder === order);
}

export type GoldSticker = { stage: Stage; shiny: boolean; crowned: boolean };
export type GoldRematch = { stage: Stage; goal: 'crown' | 'shiny' | 'streak' };
export type GoldCollection = { stickers: GoldSticker[]; next: GoldRematch | null };
export type VictoryCollection = GoldCollection & { justCompleted: boolean };
type GoldProgress = {
  campaign: Record<string, number>; shiny: Record<string, boolean>; rivals: Record<string, RivalRecord>;
};

// 금배지 전에도 진행 중인 연승을 이어 간다. 같은 연승이면 반짝 스티커가 없는 상대부터.
export function nextCrownRun({ campaign, shiny, rivals }: GoldProgress, limit: number): GoldRematch | null {
  const running = STAGES.filter(({ id }) => {
    const record = rivals[id];
    return id <= limit && [1, 2, 3].includes(campaign[id]) && crownProgress(record) > 0;
  });
  const [stage] = running.sort((a, b) => rivals[b.id].streak - rivals[a.id].streak ||
    Number(!!shiny[a.id]) - Number(!!shiny[b.id]));
  return stage ? { stage, goal: crownChance(rivals[stage.id]) ? 'crown' : 'streak' } : null;
}

// 2연승은 방금 이긴 상대와 마무리한다. 새 왕관을 딴 판에서만 다른 연승을 이어 간다.
export function followupCrownRun(
  { before, after }: { before: GoldProgress; after: GoldProgress }, stage: Stage, limit: number,
): GoldRematch | null {
  const record = after.rivals[stage.id];
  if (stage.id > limit || record?.last !== 'win' || !record.shuffle || hasCrown(before.rivals[stage.id])) return null;
  if (crownChance(record)) return { stage, goal: 'crown' };
  return hasCrown(record) ? nextCrownRun(after, limit) : null;
}

// 금배지 전에도 이번 캡슐에서 실제로 얻은 스티커의 보상만 센다.
export function capsuleStickers({ campaign, shiny, rivals }: GoldProgress, capsuleId: number, limit = Infinity): GoldSticker[] {
  return STAGES.filter(stage => stage.world === capsuleId && stage.id <= limit).map(stage => {
    const earned = campaign[stage.id] > 0;
    return { stage, shiny: earned && shiny[stage.id] === true, crowned: earned && hasCrown(rivals[stage.id]) };
  });
}

// 앨범과 셔플 결과가 같은 기록을 쓴다. 금배지가 없을 때와 수집을 끝냈을 때를 구분한다.
export function goldCollection(progress: GoldProgress, capsuleId: number, limit: number): GoldCollection | null {
  if (!hasGoldBadge(progress.campaign, capsuleId)) return null;
  const stickers = capsuleStickers(progress, capsuleId, limit);
  if (stickers.length !== STAGES_PER_CAPSULE) return null;
  return { stickers, next: goldRematch(stickers, progress.rivals) };
}

export function isCompleteSet(stickers?: GoldSticker[]) {
  return stickers?.length === STAGES_PER_CAPSULE && stickers.every(item => item.shiny && item.crowned);
}

// 일반전에서도 마지막 왕관이나 별을 딸 수 있다. 이후 승리에서는 완성 안내를 반복하지 않는다.
export function victoryCollection(
  { before, after }: { before: GoldProgress; after: GoldProgress }, capsuleId: number, limit: number, showRematches: boolean,
): VictoryCollection | null {
  const collection = goldCollection(after, capsuleId, limit);
  if (!collection) return null;
  const justCompleted = isCompleteSet(collection.stickers) && !isCompleteSet(goldCollection(before, capsuleId, limit)?.stickers);
  return showRematches || justCompleted ? { ...collection, justCompleted } : null;
}

// 한 번 이겨 왕관과 반짝 스티커를 함께 얻을 수 있는 상대가 먼저다.
function goldRematch(stickers: GoldSticker[], rivals: Record<string, RivalRecord>): GoldRematch | null {
  const chances = stickers.filter(item => crownChance(rivals[item.stage.id]));
  const crown = chances.find(item => !item.shiny) ?? chances[0];
  if (crown) return { stage: crown.stage, goal: 'crown' };
  const sticker = stickers.find(item => !item.shiny);
  if (sticker) return { stage: sticker.stage, goal: 'shiny' };

  // 남은 왕관 중 가장 가까운 것부터 도전한다. 같은 연승이면 앞 단계를 유지한다.
  const remaining = stickers.filter(item => !item.crowned).map(item => item.stage);
  const [closest] = remaining.sort((a, b) => (rivals[b.id]?.streak ?? 0) - (rivals[a.id]?.streak ?? 0));
  return closest ? { stage: closest, goal: 'streak' } : null;
}

export function goldGoalText(s: Strings, { stage, goal }: GoldRematch, progress: Pick<GoldProgress, 'shiny' | 'rivals'>) {
  if (goal === 'shiny') return s.stickers.shuffleGoal;
  if (goal === 'streak') return s.rivalry.crownRun(CROWN_STREAK - (progress.rivals[stage.id]?.streak ?? 0));
  return progress.shiny[stage.id] ? s.rivalry.crownPoint : s.rivalry.crownAndShiny;
}

// 일반전과 셔플은 같은 상대다. 설욕전은 직전에 졌던 방식으로 시작한다.
export function nextRecord(previous: RivalRecord | undefined, last: LeagueOutcome, shuffle: boolean, order?: string,
  keepCrownSetup = false): RivalRecord {
  const record: RivalRecord = {
    wins: (previous?.wins ?? 0) + Number(last === 'win'),
    draws: (previous?.draws ?? 0) + Number(last === 'draw'),
    losses: (previous?.losses ?? 0) + Number(last === 'lose'),
    streak: last === 'win' ? (previous?.streak ?? 0) + 1 : 0,
    last,
    shuffle,
  };
  if (hasCrown(previous) || record.streak >= CROWN_STREAK) record.crowned = true;
  if (shuffle && isShuffleOrder(order)) {
    if (last === 'lose') record.lostOrder = order;
    if (last === 'draw') record.drawnOrder = order;
    if (keepCrownSetup && canContinueCrownSetup(previous, record, order, previous?.crownOrder)) record.crownOrder = order;
  }
  return record;
}

export function readRivals(saved: Record<string, unknown>) {
  const rivals: Record<string, RivalRecord> = {};
  for (const { id } of STAGES) {
    const r = saved[id] as RivalRecord | undefined;
    if (!r || typeof r.shuffle !== 'boolean' || ![r.wins, r.draws, r.losses, r.streak].every(n => Number.isSafeInteger(n) && n >= 0)) continue;
    if (r.last === 'win' ? r.streak > 0 && r.streak <= r.wins
      : r.streak === 0 && ((r.last === 'lose' && r.losses > 0) || (r.last === 'draw' && r.draws > 0))) {
      const record = { ...r };
      if (hasCrown(r)) record.crowned = true;
      else delete record.crowned;
      if (!r.shuffle || r.last !== 'lose' || !isShuffleOrder(r.lostOrder)) delete record.lostOrder;
      if (!r.shuffle || r.last !== 'draw' || !isShuffleOrder(r.drawnOrder)) delete record.drawnOrder;
      if (!r.shuffle || !crownProgress(record) || !(r.losses || r.draws) || !isShuffleOrder(r.crownOrder)) delete record.crownOrder;
      rivals[id] = record;
    }
  }
  return rivals;
}

export function rivalLine(s: Strings, index: number, record?: RivalRecord) {
  if (!record) return s.stickers.taunts[index];
  // 승패는 블루 기준이고 대사는 상대가 한다. 왕관과 연승 안내는 그대로 우선한다.
  if (record.last === 'lose') return s.rivalry.afterLoss[index];
  if (record.last === 'draw') return s.rivalry.tiebreak;
  if (crownChance(record)) return s.rivalry.crownPoint;
  return record.streak >= 2 ? s.rivalry.stopStreak(record.streak) : s.rivalry.afterWin[index];
}

export function scoreLine(s: Strings, record: RivalRecord) {
  const score = s.rivalry.score(record.wins, record.draws, record.losses);
  return record.streak >= 2 ? score + ' · ' + s.rivalry.streak(record.streak) : score;
}

// 고정한 퍼즐의 상대 전적은 배치별 최단 기록과 달리 일반전과 셔플을 합쳐서 보여 준다.
export function rematchLine(s: Strings, record?: RivalRecord) {
  if (!record) return null;
  if (record.last === 'lose') return s.rivalry.revenge + ' · ' + scoreLine(s, record);
  if (record.last === 'draw') return s.rivalry.tiebreak;
  if (hasCrown(record)) return scoreLine(s, record);
  return crownChance(record) ? s.rivalry.crownPoint : s.rivalry.crownRun(CROWN_STREAK - record.streak);
}
