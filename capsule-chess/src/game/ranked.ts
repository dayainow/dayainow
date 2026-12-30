import type { AiPolicy } from '../engine/chessAI';

// 캡슐 랭크: AI와 겨루며 오르내리는 점수(Elo) + 티어 + 매달 바뀌는 시즌
export const START_RATING = 800;
export const MIN_RATING = 100;

export type TierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond' | 'master';
export type Tier = { id: TierId; min: number; color: string; icon: string };

export const TIERS: Tier[] = [
  { id: 'bronze', min: 0, color: '#E0A16B', icon: '🥉' },
  { id: 'silver', min: 900, color: '#C9D3DE', icon: '🥈' },
  { id: 'gold', min: 1100, color: '#FFD23F', icon: '🥇' },
  { id: 'platinum', min: 1300, color: '#6FDDB7', icon: '💠' },
  { id: 'diamond', min: 1500, color: '#58AEFF', icon: '💎' },
  { id: 'master', min: 1700, color: '#B18CFF', icon: '👑' },
];

export const tierMin = (id: TierId): number => TIERS.find(t => t.id === id)?.min ?? 0;

export const tierFor = (rating: number): Tier => [...TIERS].reverse().find(t => rating >= t.min) ?? TIERS[0];

export const nextTier = (rating: number): Tier | null => TIERS.find(t => t.min > rating) ?? null;

// 지금 티어 안에서 다음 티어까지 얼마나 왔는지 (0~1, 마스터는 1)
export const tierProgress = (rating: number): number => {
  const current = tierFor(rating);
  const next = nextTier(rating);
  if (!next) return 1;
  return Math.min(1, Math.max(0, (rating - current.min) / (next.min - current.min)));
};

// 골드부터는 매판 시작 배치가 섞임 (캡슐 셔플) — 외운 수가 아닌 진짜 실력 대결
export const SHUFFLE_FROM = 1100;
export const usesShuffle = (rating: number): boolean => rating >= SHUFFLE_FROM;

// 상대 AI 사다리: 점수가 높을수록 깊이 읽고 실수가 적음
const OPPONENTS: { rating: number; ai: AiPolicy; avatar: string }[] = [
  { rating: 500, ai: { depth: 1, blunder: 0.6 }, avatar: 'bP' },
  { rating: 600, ai: { depth: 1, blunder: 0.45 }, avatar: 'bP' },
  { rating: 700, ai: { depth: 1, blunder: 0.3 }, avatar: 'bP' },
  { rating: 800, ai: { depth: 2, blunder: 0.35 }, avatar: 'bN' },
  { rating: 900, ai: { depth: 2, blunder: 0.25 }, avatar: 'bN' },
  { rating: 1000, ai: { depth: 2, blunder: 0.15 }, avatar: 'bB' },
  { rating: 1100, ai: { depth: 3, blunder: 0.2 }, avatar: 'bB' },
  { rating: 1200, ai: { depth: 3, blunder: 0.12 }, avatar: 'bR' },
  { rating: 1300, ai: { depth: 3, blunder: 0.06 }, avatar: 'bR' },
  { rating: 1400, ai: { depth: 4, blunder: 0.1 }, avatar: 'bQ' },
  { rating: 1500, ai: { depth: 4, blunder: 0.05 }, avatar: 'bQ' },
  { rating: 1600, ai: { depth: 4, blunder: 0.02 }, avatar: 'bK' },
  { rating: 1700, ai: { depth: 4, blunder: 0 }, avatar: 'bK' },
];

export type Opponent = { rating: number; ai: AiPolicy; avatar: string };
export type RankedDefeat = { opponent: number; repeated: boolean };

export const readRankedDefeat = (value: unknown): RankedDefeat | undefined => {
  if (!value || typeof value !== 'object' || !('opponent' in value) || !('repeated' in value)) return;
  const { opponent, repeated } = value;
  if (typeof opponent === 'number' && typeof repeated === 'boolean' && OPPONENTS.some(o => o.rating === opponent)) {
    return { opponent, repeated };
  }
};

const RATING_SPREAD = 80;
const closestOpponent = (target: number): Opponent =>
  OPPONENTS.reduce((best, o) => (Math.abs(o.rating - target) < Math.abs(best.rating - target) ? o : best));

// 내 점수 근처의 상대 (매번 조금씩 위아래로 흔들어 같은 상대만 나오지 않게)
export const opponentFor = (rating: number, random: () => number = Math.random): Opponent =>
  closestOpponent(rating + (random() * 2 - 1) * RATING_SPREAD);

export const expectedScore = (player: number, opponent: number): number => 1 / (1 + 10 ** ((opponent - player) / 400));

// 처음 10판은 크게 움직여 제자리를 빨리 찾음
const kFactor = (games: number): number => (games < 10 ? 40 : 24);

export type RankedOutcome = 'win' | 'loss' | 'draw';
const SCORE: Record<RankedOutcome, number> = { win: 1, draw: 0.5, loss: 0 };

// 점수 변화. 이기면 최소 +1, 지면 최소 -1 (아무 변화 없는 판이 없게)
export const ratingChange = (player: number, opponent: number, outcome: RankedOutcome, games: number): number => {
  const change = Math.round(kFactor(games) * (SCORE[outcome] - expectedScore(player, opponent)));
  if (outcome === 'win') return Math.max(1, change);
  if (outcome === 'loss') return Math.min(-1, change);
  return change;
};

// 한 판 동안 같은 추첨값을 써서 결과 창과 로비, 실제 대국의 상대를 맞춘다.
export const rankedPreview = (rating: number, games: number, roll: number, lastDefeat?: RankedDefeat) => {
  // 체크메이트를 당하면 직전 상대와 새 점수 중 낮은 쪽에 맞춘다.
  // 같은 상대에게 또 지면 평소 매칭 범위의 하단을 노린다. 기권으로는 발동하지 않는다.
  const opponent = lastDefeat
    ? closestOpponent(Math.min(lastDefeat.opponent, rating - (lastDefeat.repeated ? RATING_SPREAD : 0)))
    : opponentFor(rating, () => roll);
  const revenge = lastDefeat?.opponent === opponent.rating;
  const gain = ratingChange(rating, opponent.rating, 'win', games);
  const winRating = rating + gain;
  const next = nextTier(rating);
  const promotion = next && winRating >= next.min ? next.id : null;
  return { opponent, gain, winRating, promotion, shuffle: usesShuffle(rating), revenge };
};

// 시즌 = 달력의 한 달 ('2026-11'). 시즌 번호는 첫 오늘의 퍼즐이 나온 달부터 1
export const seasonKey = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
export const seasonNumber = (key: string, epoch = '2026-10-01'): number => {
  const [y, m] = key.split('-').map(Number);
  const [ey, em] = epoch.split('-').map(Number);
  return Math.max(1, (y - ey) * 12 + (m - em) + 1);
};

// 새 시즌: 높은 점수는 시작 점수 쪽으로 절반만큼 내려옴 (다시 올라가는 재미, 실력 차는 유지)
export const softReset = (rating: number): number => (rating <= START_RATING ? rating : Math.round((rating + START_RATING) / 2));
