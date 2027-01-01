import { isShuffleOrder } from '../engine/shuffle';
import { crownChance, type RivalRecord } from './rivalry';
import { STAGES, nextStageId, type Stage } from './stages';

export const COLLECTION = ['dragon', 'fox', 'mech'] as const;
export const SKINS = [...COLLECTION, 'classic', 'stellar', 'grove'] as const;
export type PieceSkin = typeof SKINS[number];
export const isSkin = (id: unknown): id is PieceSkin => SKINS.some(key => key === id);
type Collection = { campaign: Record<string, number>; shiny: Record<string, boolean> };
type Medals = Collection & { skinFirstWins: Partial<Record<PieceSkin, number>> };
export type MedalRetry = { skin: PieceSkin; stageId: number };
type MedalProgress = Medals & { rivals: Record<string, RivalRecord>; medalRetry?: MedalRetry };
type PhotoProgress = MedalProgress & { photoStars: PieceSkin[]; photoRetry?: PieceSkin };

export function hasGrove(progress: Collection) {
  return STAGES.some(({ id }) => progress.shiny[id] === true && progress.campaign[id] > 0);
}

// 홈과 같은 단계부터 이어 두고, 끝까지 이겼다면 아직 반짝 스티커가 없는 상대와 다시 둔다.
export function skinMatch({ campaign, shiny }: Collection, limit = STAGES.length, medalStage?: number) {
  const stages = STAGES.slice(0, limit);
  const next = nextStageId(campaign);
  const stage = stages.find(s => s.id === next);
  if (stage) return { stage, shuffle: false };

  const cleared = stages.filter(s => campaign[s.id] > 0);
  // 메달로 바로 만날 수 있는 상대와 아래 추천이 겹치지 않게 한다.
  const others = cleared.filter(s => s.id !== medalStage);
  const rematch = others.find(s => !shiny[s.id]) ?? others[others.length - 1] ?? cleared[0];
  return rematch ? { stage: rematch, shuffle: true } : null;
}

export function availableSkin(id: unknown, progress: Collection): PieceSkin {
  if (!isSkin(id) || (id === 'grove' && !hasGrove(progress))) return 'classic';
  return id;
}

// 메달 재대결은 이 스킨으로 처음 이긴 상대만 허용한다. 이미 반짝 스티커를 얻었어도 다시 둘 수 있다.
export function medalMatch(
  progress: Medals,
  skin: unknown,
  limit = STAGES.length,
) {
  if (!isSkin(skin) || availableSkin(skin, progress) !== skin) return null;
  const id = progress.skinFirstWins[skin];
  const stage = STAGES.find(s => s.id === id && s.id <= limit);
  if (!stage || ![1, 2, 3].includes(progress.campaign[stage.id])) return null;
  return { skin, stage };
}

// 새 저장 필드 없이 예전 기록도 인정한다. 사진은 완성된 전체 기록으로, 재대결은 현재 판의 범위로 판정한다.
export function hasMedalPhoto(progress: Medals) {
  return SKINS.every(skin => medalMatch(progress, skin) !== null);
}

// 같은 판에서 왕관과 반짝 스티커를 함께 얻는 상대, 왕관, 반짝 스티커 순이다.
function bestReward(stages: Stage[], progress: MedalProgress) {
  const chances = stages.filter(stage => crownChance(progress.rivals[stage.id]));
  const missing = (stage: Stage) => !progress.shiny[stage.id];
  return chances.find(missing) ?? chances[0] ?? stages.find(missing) ?? stages[0];
}

// 배치는 복사하지 않고 같은 라이벌의 마지막 셔플 기록에서만 읽는다.
function retryOrder(rival?: RivalRecord) {
  const order = rival?.last === 'lose' ? rival.lostOrder : rival?.last === 'draw' ? rival.drawnOrder : undefined;
  return rival?.shuffle && isShuffleOrder(order) ? order : null;
}

// 연승이 끊기면 추천 상대가 바뀔 수 있어 첫 승 재도전은 원래 상대를 따른다.
export function medalRetryMatch(progress: MedalProgress, limit = STAGES.length) {
  const pending = progress.medalRetry;
  if (!pending || !isSkin(pending.skin) || availableSkin(pending.skin, progress) !== pending.skin ||
      progress.skinFirstWins[pending.skin]) return null;
  const stage = STAGES.find(s => s.id === pending.stageId && s.id <= limit);
  if (!stage || ![1, 2, 3].includes(progress.campaign[stage.id])) return null;
  const rival = progress.rivals[stage.id];
  const order = retryOrder(rival);
  return order ? { skin: pending.skin, stage, order, draw: rival.last === 'draw' } : null;
}

export function photoRetryMatch(progress: PhotoProgress, limit = STAGES.length) {
  const skin = progress.photoRetry;
  if (!skin || progress.photoStars.includes(skin) || !hasMedalPhoto(progress)) return null;
  const match = medalMatch(progress, skin, limit);
  if (!match) return null;
  const order = retryOrder(progress.rivals[match.stage.id]);
  return order ? { ...match, order } : null;
}

// 금별은 각 스킨의 첫 승 상대에게서만 얻는다. 같은 상대에 여러 스킨이 있으면 사진 순서를 따른다.
export function nextPhotoMatch(progress: PhotoProgress, limit = STAGES.length) {
  if (!hasMedalPhoto(progress)) return null;
  const matches = SKINS.filter(skin => !progress.photoStars.includes(skin))
    .map(skin => medalMatch(progress, skin, limit)).filter(match => match !== null);
  const stage = bestReward(matches.map(match => match.stage), progress);
  return matches.find(match => match.stage === stage) ?? null;
}

export function medalChallenge(progress: MedalProgress, skin: unknown, limit = STAGES.length) {
  if (!isSkin(skin) || availableSkin(skin, progress) !== skin || progress.skinFirstWins[skin]) return null;
  const cleared = STAGES.filter(stage => stage.id <= limit && [1, 2, 3].includes(progress.campaign[stage.id]));
  const stage = bestReward(cleared, progress);
  return stage ? { skin, stage } : null;
}

// 사진에 쓰이는 기존 메달은 전체 기록에서 세고, 마지막 대국만 현재 판의 범위에서 고른다.
export function lastMedalChallenge(progress: MedalProgress, limit = STAGES.length) {
  const missing = SKINS.filter(skin => !medalMatch(progress, skin));
  return missing.length === 1 ? medalChallenge(progress, missing[0], limit) : null;
}

// 첫 반짝 스티커를 받은 판에서만 옷장과 같은 상대에게 새싹 수호대로 도전한다.
export function groveDebut({ before, after }: { before: MedalProgress; after: MedalProgress }, limit = STAGES.length) {
  return !hasGrove(before) && hasGrove(after) ? medalChallenge(after, 'grove', limit) : null;
}

// 첫 승 도전에서 메달을 새로 땄을 때만 다음 세트를 제안한다. 방금 열린 새싹 수호대가 먼저다.
export function followupMedalChallenge(
  { before, after }: { before: MedalProgress; after: MedalProgress }, played: PieceSkin, limit = STAGES.length,
) {
  if (before.skinFirstWins[played] || !medalMatch(after, played, limit)) return null;
  const next = !hasGrove(before) && hasGrove(after) ? 'grove'
    : SKINS.find(id => !after.skinFirstWins[id] && availableSkin(id, after) === id);
  return next ? medalChallenge(after, next, limit) : null;
}
