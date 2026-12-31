import { crownChance, type RivalRecord } from './rivalry';
import { STAGES, nextStageId } from './stages';

export const COLLECTION = ['dragon', 'fox', 'mech'] as const;
export const SKINS = [...COLLECTION, 'classic', 'stellar', 'grove'] as const;
export type PieceSkin = typeof SKINS[number];
export const isSkin = (id: unknown): id is PieceSkin => SKINS.some(key => key === id);
type Collection = { campaign: Record<string, number>; shiny: Record<string, boolean> };
type Medals = Collection & { skinFirstWins: Partial<Record<PieceSkin, number>> };
type MedalProgress = Medals & { rivals: Record<string, RivalRecord> };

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

// 첫 승 도전도 깬 상대와의 셔플 실전이다. 한 번에 왕관과 반짝 스티커까지 얻는 상대를 먼저 고른다.
export function medalChallenge(progress: MedalProgress, skin: unknown, limit = STAGES.length) {
  if (!isSkin(skin) || availableSkin(skin, progress) !== skin || progress.skinFirstWins[skin]) return null;
  const cleared = STAGES.filter(stage => stage.id <= limit && [1, 2, 3].includes(progress.campaign[stage.id]));
  const chances = cleared.filter(stage => crownChance(progress.rivals[stage.id]));
  const missing = (stage: typeof STAGES[number]) => !progress.shiny[stage.id];
  const stage = chances.find(missing) ?? chances[0] ?? cleared.find(missing) ?? cleared[0];
  return stage ? { skin, stage } : null;
}

// 사진에 쓰이는 기존 메달은 전체 기록에서 세고, 마지막 대국만 현재 판의 범위에서 고른다.
export function lastMedalChallenge(progress: MedalProgress, limit = STAGES.length) {
  const missing = SKINS.filter(skin => !medalMatch(progress, skin));
  return missing.length === 1 ? medalChallenge(progress, missing[0], limit) : null;
}
