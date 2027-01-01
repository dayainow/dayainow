import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../../src/analytics';
import { DemoGate } from '../../src/demo/DemoGate';
import { AVAILABLE_PUZZLES, DEMO_STAGES, FULL_GAME } from '../../src/demo/edition';
import { warmupNumber } from '../../src/puzzles/practice';
import { canRematchHighlight, closeRematchTarget, rematchPace, rematchTarget, shuffleBest } from '../../src/puzzles/highlights';
import { lastStarStage, newBadge, newGoldBadge, opponentFor, stageInCapsule } from '../../src/campaign/league';
import {
  CROWN_STREAK, crownProgress, followupCrownRun, goldCollection, goldGoalText, nextCrownRun,
  rivalLine, scoreLine, victoryCollection, type GoldRematch,
} from '../../src/campaign/rivalry';
import { SKINS, followupMedalChallenge, groveDebut, lastMedalChallenge, medalChallenge, medalMatch, medalRetryMatch, nextPhotoMatch, photoRetryMatch } from '../../src/campaign/skins';
import {
  type RestartMode, type Stage, buildStageBoard, followupStarChallenge, getStage, isStageUnlocked, nextStageId,
  restartStageBoard, restoreStageShuffle, stageStarChallenge, starGoal, starsFor,
} from '../../src/campaign/stages';
import { BattleIntro } from '../../src/components/BattleIntro';
import { ChessBoard } from '../../src/components/ChessBoard';
import { EvolutionOverlay } from '../../src/components/EvolutionOverlay';
import { GameControls } from '../../src/components/GameControls';
import { LeagueVictory, type LeagueWin } from '../../src/components/LeagueVictory';
import { CrownMeter } from '../../src/components/RivalSticker';
import { RivalTag, RivalTactics } from '../../src/components/RivalTactics';
import { ResultModal } from '../../src/components/ResultModal';
import { ShuffleRetryButton } from '../../src/components/ShuffleRetryButton';
import { ReviewSheet, useReview } from '../../src/components/ReviewSheet';
import { WinningMove } from '../../src/components/WinningMove';
import { MODAL_SWAP_MS, ShareCardModal, type ShareContent } from '../../src/components/ShareCard';
import type { Move } from '../../src/engine/chessEngine';
import { backRankOrder } from '../../src/engine/shuffle';
import { feedback } from '../../src/feedback/feedback';
import { battleText } from '../../src/game/battleText';
import { battleEvent } from '../../src/game/commentary';
import { type GuideStep, captureGuideMove, firstGuideMove, suggestedBlueMove } from '../../src/game/guide';
import { powerOf } from '../../src/game/material';
import { type ReviewStart, reviewStartAt, useChessGame } from '../../src/game/useChessGame';
import { type PracticedMove, type ReviewPosition, matchesReviewPosition, matchedPractice, practiceReplay, replayedMove, winningMove } from '../../src/game/review';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { type Progress, loadLatestProgress, recordGuideDone, recordLeagueResult, recordStat } from '../../src/storage/progress';
import { requestReviewLater } from '../../src/review';
import { palette } from '../../src/theme';
import { DialogBox } from '../../src/ui/DialogBox';
import { GameButton } from '../../src/ui/GameButton';
import { MascotFace } from '../../src/ui/MascotFace';
import { PieceImage, SkinContext, usePieceSkin } from '../../src/ui/PieceImage';
import { useSkinEquipment, type SkinEquipment } from '../../src/ui/useSkinEquipment';
import { TeamPanel } from '../../src/ui/TeamPanel';
import { useDelayedFlag } from '../../src/ui/useDelayedFlag';
import { Text } from '../../src/ui/Text';

const EVOLVE_DELAY = 420; // 기물이 끝 줄에 미끄러져 도착한 뒤 진화 연출 시작
const RESULT_DELAY_MS = 1100; // 체크메이트 도장을 보고 나서 결과 창
const isRecordEntry = (entry?: string) => entry === 'best' || entry === 'best-next' || entry === 'gold';
const isMedalRematch = (entry?: string) => entry === 'medal' || entry === 'photo-retry' || entry === 'photo-record';
const isMedalChallenge = (entry?: string) => entry === 'medal-challenge' || entry === 'medal-retry';
const isMedalEntry = (entry?: string) => isMedalRematch(entry) || isMedalChallenge(entry);
const isCrownEntry = (entry?: string) => entry === 'crown' || entry === 'crown-next';
const stageLimit = FULL_GAME ? Infinity : DEMO_STAGES;

export default function StageRoute() {
  const { stage: stageParam, firstBattle, entry, skin, position } = useLocalSearchParams<{
    stage: string; firstBattle?: string; entry?: string; skin?: string; position?: string;
  }>();
  const stage = getStage(Number(stageParam));
  if (!stage) return <Redirect href="/campaign" />;
  // 다음 단계로 넘어가면 판 상태가 새로 시작되도록 key로 다시 마운트
  const quickStart = isRecordEntry(entry) || entry === 'skins' || isMedalEntry(entry) || entry === 'highlight' ||
    (stage.id === 1 && firstBattle === '1');
  const medalSkin = isMedalEntry(entry) ? skin : undefined;
  const play = <StagePlay key={[stage.id, entry, medalSkin, position].join('/')} stage={stage} entry={entry} quickStart={quickStart}
    medalSkin={medalSkin} position={position} />;
  return stage.id <= DEMO_STAGES ? play : <DemoGate backTo="/campaign">{play}</DemoGate>;
}

type BattleProps = { stage: Stage; quickStart: boolean; entry?: string };

function StagePlay({ medalSkin, position, ...props }: BattleProps & { medalSkin?: string; position?: string }) {
  const { stage, entry } = props;
  const equipment = useSkinEquipment();
  const [progress, setProgress] = useState<Progress | null>(null);
  useEffect(() => {
    loadLatestProgress().then(setProgress);
  }, []);
  if (!progress) return null;
  if (entry === 'highlight') {
    const item = progress.highlights.find(h => h.position === position && h.stageId === stage.id);
    if (!item || !canRematchHighlight(item, progress.campaign)) return <Redirect href="/highlights" />;
    const restored = item.shuffle ? restoreStageShuffle(stage, item.openingOrder) ?? buildStageBoard(stage, true) : undefined;
    return <Battle {...props} progress={progress} restored={restored} puzzleStart={!item.shuffle || !!item.openingOrder} />;
  }
  if ((entry === 'skins' || isRecordEntry(entry)) && !isStageUnlocked(progress.campaign, stage.id)) return <Redirect href="/campaign" />;
  if (entry === 'gold') {
    if (lastStarStage(progress.campaign, stage.world)?.id !== stage.id) return <Redirect href="/campaign" />;
  } else if (isRecordEntry(entry) && !progress.bestMoves[stage.id]) return <Redirect href="/campaign" />;
  const replay = entry === 'revenge' || entry === 'tiebreak' || entry === 'crown-retry';
  if ((entry === 'album' || replay) && !(progress.campaign[stage.id] > 0)) return <Redirect href="/campaign" />;
  if (replay) {
    // 직전 결과가 바뀌었다면 예전 링크로 다른 판을 시작하지 않는다.
    const rival = progress.rivals[stage.id];
    const order = entry === 'revenge' ? rival?.lostOrder : entry === 'tiebreak' ? rival?.drawnOrder : rival?.crownOrder;
    const restored = restoreStageShuffle(stage, order);
    return restored ? <Battle {...props} progress={progress} restored={restored} /> : <Redirect href="/campaign" />;
  }
  const pick = isCrownEntry(entry) ? nextCrownRun(progress, stageLimit)
    : entry === 'album' || entry === 'album-next' ? goldCollection(progress, stage.world, stageLimit)?.next : null;
  const collectionGoal = pick?.stage.id === stage.id ? pick : undefined;
  if ((entry === 'album-next' || isCrownEntry(entry)) && !collectionGoal) return <Redirect href="/campaign" />;
  if (isMedalEntry(entry)) {
    const retry = entry === 'photo-retry' ? photoRetryMatch(progress, stageLimit)
      : entry === 'medal-retry' ? medalRetryMatch(progress, stageLimit) : null;
    const match = entry === 'photo-retry' || entry === 'medal-retry' ? retry : isMedalRematch(entry) ? medalMatch(progress, medalSkin, stageLimit)
      : medalChallenge(progress, medalSkin, stageLimit);
    if (!match || match.skin !== medalSkin || match.stage.id !== stage.id) return <Redirect href="/skins" />;
    const order = entry === 'photo-record' ? progress.photoRecords[match.skin]?.order : retry?.order;
    const restored = order ? restoreStageShuffle(stage, order) : null;
    if ((retry || entry === 'photo-record') && !restored) return <Redirect href="/skins" />;
    // 직접 착용하기 전까지는 메달 도전과 재대결에서만 선택한 스킨을 쓴다.
    return (
      <SkinContext.Provider value={{ skin: match.skin, setSkin: () => {} }}>
        <Battle {...props} progress={progress} equipment={equipment} restored={restored ?? undefined} />
      </SkinContext.Provider>
    );
  }
  const restored = isCrownEntry(entry) ? restoreStageShuffle(stage, progress.rivals[stage.id]?.crownOrder) : null;
  return <Battle {...props} progress={progress} collectionGoal={collectionGoal} restored={restored ?? undefined} />;
}

function Battle({ stage, quickStart, entry, progress, collectionGoal, restored, equipment, puzzleStart = false }: BattleProps & {
  progress: Progress; collectionGoal?: GoldRematch; restored?: ReturnType<typeof buildStageBoard>;
  puzzleStart?: boolean; equipment?: SkinEquipment;
}) {
  const strings = useStrings();
  const { width, height } = useWindowDimensions();
  const compact = height < 660 || width < 360;
  const column = [styles.column, compact && styles.compactColumn];
  const [shuffle, setShuffle] = useState(!!restored || !!collectionGoal || entry === 'album' || isMedalEntry(entry));
  const [initialBoard] = useState(() => restored ?? buildStageBoard(stage, shuffle));
  // 앨범에서 처음 시작한 판은 제외하고, 승리 화면에서 다른 상대에게 둔 첫 수만 센다.
  const followup = useRef<'next' | 'shuffle' | 'retry' | undefined>(
    entry === 'next' || entry === 'best-next' || entry === 'album-next' || entry === 'crown-next' ? 'next' : undefined);
  const game = useChessGame({ initialBoard, ai: stage.ai });
  // 같은 화면에서 여러 번 섞어도 이번 판의 첫 수 직전 배치를 사용한다.
  const openingBoard = game.history[0]?.board ?? game.board;
  const [win, setWin] = useState<LeagueWin | null>(null);
  const [latest, setLatest] = useState(progress);
  const record = latest.rivals[stage.id];
  const [puzzleRun, setPuzzleRun] = useState(puzzleStart);
  const [continuedOrder, setContinuedOrder] = useState(
    restored && (isCrownEntry(entry) || entry === 'crown-retry') ? record?.crownOrder : undefined);
  const [retryPoint, setRetryPoint] = useState<ReviewPosition | PracticedMove>();
  const practiced = retryPoint && 'move' in retryPoint ? retryPoint : undefined;
  const [fromReview, setFromReview] = useState(false);
  const [practiceStart, setPracticeStart] = useState<ReviewStart | null>(null);
  const shufflePractice = shuffle && fromReview;
  const revenge = !fromReview && record?.last === 'lose';
  const { skin } = usePieceSkin();
  const [sharing, setSharing] = useState<ShareContent | null>(null);
  const [hideResult, setHideResult] = useState(false); // 공유 창을 보는 동안 결과 창을 잠깐 숨김
  const swapTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [rewinds, setRewinds] = useState(0);
  const pendingSolution = useRef<Move | null>(null);
  const firstMove = useRef(true);
  const [hint, setHint] = useState<Move | null>(null);
  const [hints, setHints] = useState(0);
  const [undos, setUndos] = useState(0); // 이번 판에서 무르기한 횟수 (다시 시작하면 0)
  const [notice, setNotice] = useState<string | null>(null); // 실황 대신 잠깐 보여 줄 안내
  const [showIntro, setShowIntro] = useState(!quickStart && !shuffle && entry !== 'next');
  const [showTactics, setShowTactics] = useState(false);
  // 첫 배틀 가이드: 1단계를 처음 하는 사람에게만 (한 번 끝내면 다시 안 나옴)
  const guideEligible = stage.id === 1 && !progress.guideDone && !(progress.campaign[1] > 0);
  const [guide, setGuide] = useState<GuideStep | null>(null);
  const [selected, setSelected] = useState<{ r: number; c: number } | null>(null);
  const [evolving, setEvolving] = useState<'w' | null>(null);
  const evolveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const badgeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const opponent = opponentFor(stage);
  const opponentName = strings.league.opponents[opponent.index];
  const maxPower = useMemo(() => ({ w: powerOf(initialBoard, 'w'), b: powerOf(initialBoard, 'b') }), [initialBoard]);
  const nextId = isMedalEntry(entry) ? nextStageId(progress.campaign) : stage.id + 1;
  const nextStage = nextId ? getStage(nextId) : undefined;
  const won = game.result?.winner === 'w';
  const order = shuffle ? backRankOrder(openingBoard) : '';
  const photoRun = isMedalRematch(entry) && shuffle && (win?.before ?? latest).photoStars.length === SKINS.length
    && (!latest.photoRecords[skin] || latest.photoRecords[skin].order === order);
  const recordRun = puzzleRun || photoRun;
  const bestForBoard = (saved: Progress) => photoRun ? saved.photoRecords[skin]?.best
    : shuffle ? shuffleBest(saved.highlights, stage.id, order) : saved.bestMoves[stage.id];
  const best = recordRun && !fromReview && !undos && !hints && !game.isGameOver ? bestForBoard(latest) : undefined;
  // 힌트와 무르기를 써도 연승은 이어진다. 복기 연습은 연승에 포함하지 않는다.
  const streak = fromReview || game.isGameOver ? 0 : crownProgress(record);
  const pace = rematchPace(best, game.blueMoves);
  const cue = game.canPlayerMove && pace?.cue;
  const moveCount = strings.battle.movesUsed(game.blueMoves) + (pace ? ' / ' + pace.limit : '');
  const recordBadge = cue && (
    <View accessible accessibilityLiveRegion="polite"
      accessibilityLabel={[strings.side.w, strings.battle.recordGoal[cue], moveCount].join(' · ')}
      style={[styles.goal, cue === 'beat' ? styles.lastChance : styles.earned]}>
      <Text style={[styles.goalText, compact && styles.smallGoal, cue === 'beat' && styles.lastChanceText]}>
        {strings.battle.recordGoal[cue]} {game.blueMoves} / {pace.limit}
      </Text>
    </View>
  );
  // 마지막 기회에 이긴 판은 다음 목표로 넘어가지 않고 결과 창과 같은 별을 표시한다.
  const goal = shuffle || game.isGameOver ? null : starGoal(stage, game.blueMoves, undos + hints);
  // 좁은 화면에서 두 목표가 나란히 뜨면 팀 이름 자리도 쓴다. 팀 기물과 전력은 그대로 둔다.
  const compactTeam = width < 420 && (!shuffle || recordRun);
  const teamName = compactTeam && goal && recordBadge ? undefined : compactTeam ? strings.side.w : strings.battle.me;
  const earnedStars = !shuffle && game.isGameOver && game.result?.winner === 'w'
    ? starsFor(stage, game.result.blueMoves, undos + hints) : 0;
  const starPar = earnedStars === 2 && !fromReview && undos + hints === 0
    && game.blueMoves === stage.par + 1 && win?.after.campaign[stage.id] === 2 ? stage.par : undefined;
  // 한 수 차이 문구는 기존 목표로 판단한다. 금별 사진에서는 더 늦게 이겼어도 다음 목표를 연습한다.
  const helped = undos + hints > 0;
  const recordWin = win && recordRun && !fromReview && won ? win : undefined;
  const recordTarget = recordWin && closeRematchTarget(bestForBoard(recordWin.before), game.blueMoves, helped);
  const photoBest = recordWin && photoRun && !helped ? bestForBoard(recordWin.after) : undefined;
  const drillTarget = photoBest ? rematchTarget(photoBest) : recordTarget;
  const review = useReview(game, { drillOnLoss: !fromReview, starPar, recordTarget: drillTarget });
  const resultReady = useDelayedFlag(game.isGameOver, RESULT_DELAY_MS) && game.isGameOver;

  useEffect(() => {
    if (!showIntro && guideEligible) startGuide('move');
  }, [showIntro, guideEligible]);

  useEffect(() => {
    if (!showIntro) track('stage_start', { stage: stage.id, shuffle, source: quickStart || entry === 'next' ? 'quick' : 'intro' });
  }, [showIntro]);

  useEffect(() => {
    return () => {
      clearTimeout(evolveTimer.current);
      clearTimeout(swapTimer.current);
      clearTimeout(badgeTimer.current);
      clearTimeout(reviewTimer.current);
    };
  }, []);

  // 결과 창을 닫았다가 다시 열어도 한 판의 전적은 한 번만 기록한다.
  useEffect(() => {
    if (!game.isGameOver || !game.result) return;
    const outcome = game.result.winner === 'w' ? 'win' : game.result.winner ? 'lose' : 'draw';
    if (outcome === 'win') feedback.win();
    else if (outcome === 'draw') feedback.clear();
    else feedback.lose();
    // 셔플 복기는 실전 패배와 시작 배치를 그대로 둔다. 연습 결과로 보상이나 승수를 만들지 않는다.
    if (shufflePractice) return;
    track('stage_end', { stage: stage.id, shuffle, result: outcome, moves: game.result.blueMoves, stars: earnedStars, undos, revenge });
    let active = true;
    recordLeagueResult(stage.id, {
      outcome, stars: earnedStars, shuffle, fromReview, skin, moves: game.result.blueMoves, helped,
      medalRematch: isMedalRematch(entry),
      medalChallenge: isMedalChallenge(entry),
      // 새 셔플이 우연히 같은 순서여도 왕관 배치를 선택한 것으로 보지 않는다.
      keepCrownSetup: shuffle && !recordRun && !isMedalEntry(entry) && (record?.last !== 'win' || continuedOrder === order),
      openingOrder: shuffle ? backRankOrder(openingBoard) : undefined,
      finish: winningMove(game), practiced,
    }).then(saved => {
      if (!active) return;
      setLatest(saved.after);
      if (outcome !== 'win') return;
      setWin(saved);
      const badge = newBadge(saved.before.campaign, saved.after.campaign);
      if (badge || newGoldBadge(saved.before.campaign, saved.after.campaign)) {
        badgeTimer.current = setTimeout(feedback.badge, 900);
      }
      if (badge) reviewTimer.current = requestReviewLater('badge');
    });
    return () => { active = false; };
  }, [game.isGameOver]);

  // 가이드가 지금 추천하는 수 (내 차례일 때만)
  const guideMove =
    guide && guide !== 'done' && game.turn === 'w' && !game.isGameOver
      ? guide === 'move'
        ? game.lastMove
          ? null
          : firstGuideMove(game.board)
        : captureGuideMove(game.board)
      : null;

  // 잡을 기회가 없으면 잡기 안내는 건너뛰고 마무리
  useEffect(() => {
    if (guide === 'capture' && game.turn === 'w' && !game.isGameOver && !guideMove) finishGuide();
  }, [guide, game.turn, game.board]);

  const startGuide = (step: GuideStep) => {
    setGuide(step);
    track('guide_step', { step });
  };

  const finishGuide = () => {
    startGuide('done');
    recordGuideDone();
  };

  // 내 수가 들어오면 가이드를 다음 단계로
  const advanceGuide = () => {
    if (guide === 'move') startGuide('capture');
    else if (guide === 'capture') finishGuide();
    else if (guide === 'done') setGuide(null);
  };

  // 내 폰이 끝 줄에 닿으면 진화 연출
  const handleMove = (move: Move) => {
    if (firstMove.current) {
      firstMove.current = false;
      track('stage_first_move', { stage: stage.id, shuffle, followup: followup.current, revenge, skin: fromReview ? undefined : skin });
      followup.current = undefined;
    }
    const mover = game.board[move.fromR][move.fromC];
    setNotice(null);
    setHint(null);
    advanceGuide();
    game.move(move);
    if (mover === 'wP' && move.toR === 0) {
      evolveTimer.current = setTimeout(() => {
        setEvolving('w');
        if (!shufflePractice) recordStat('evolutions');
      }, EVOLVE_DELAY);
    }
  };

  // 복기 시점으로 돌아온 다음에만 정답을 한 번 둔다. 바로 메이트가 되더라도
  // 원래 패배와 이번 결과를 구분하고, 진화와 무르기는 직접 둔 수처럼 처리한다.
  useEffect(() => {
    const move = pendingSolution.current;
    pendingSolution.current = null;
    if (move && fromReview && game.canPlayerMove) handleMove(move);
  }, [rewinds]);

  // 결과 창 → 공유 창 (닫히는 애니메이션이 끝난 뒤 띄움)
  const openShare = (content: ShareContent) => {
    setHideResult(true);
    swapTimer.current = setTimeout(() => setSharing(content), MODAL_SWAP_MS);
  };
  const closeShare = () => {
    setSharing(null);
    swapTimer.current = setTimeout(() => setHideResult(false), MODAL_SWAP_MS);
  };

  // 처음부터 다시: 무르기 횟수, 지난 판 결과(별·배지), 대기 중인 연출·소리도 새로
  const restart = (mode: RestartMode = 'same', options?: { fromPuzzle?: boolean; practiced?: PracticedMove }) => {
    const mix = mode === 'same' ? shuffle : mode === 'shuffle';
    if (mode !== 'same' || options?.fromPuzzle) setContinuedOrder(undefined);
    const sameSetup = mode !== 'shuffle' && mix === shuffle;
    setPuzzleRun(!!options?.fromPuzzle || (puzzleRun && sameSetup));
    // 연습에서 맞힌 수가 수순에 남아 있으면 같은 배치의 첫 실전까지 기억한다.
    const solved = fromReview && sameSetup && replayedMove(practiced, game) ? practiced : undefined;
    setRetryPoint(solved ?? (mode === 'same' ? options?.practiced ?? review.lossPoint : undefined));
    followup.current = game.isGameOver && won && !shufflePractice ? (mix ? 'shuffle' : 'retry') : undefined;
    setShuffle(mix);
    setFromReview(false);
    setPracticeStart(null);
    setRewinds(n => n + 1);
    clearTimeout(reviewTimer.current);
    firstMove.current = true;
    track('stage_start', { stage: stage.id, shuffle: mix, source: 'restart' });
    clearTimeout(evolveTimer.current);
    clearTimeout(badgeTimer.current);
    setHideResult(false);
    review.reset();
    setWin(null);
    game.reset(restartStageBoard(stage, openingBoard, mode));
    setUndos(0);
    setHints(0);
    setHint(null);
    setSelected(null);
    setNotice(null);
    if (guide === 'move' || guide === 'capture') setGuide('move');
  };

  const resumeReview = (start: ReviewStart, { solution, hint }: { solution?: Move; hint?: Move } = {}) => {
    if (!game.retryFrom(start)) return;
    // 복기에서 본 추천 수는 제외하고 한 수 연습에서 맞힌 답만 남긴다.
    setRetryPoint(solution && review.lossPoint ? { ...review.lossPoint, move: solution } : undefined);
    if (shuffle) setPracticeStart(start);
    pendingSolution.current = solution ?? null;
    setFromReview(true);
    review.reset();
    setRewinds(n => n + 1);
    setSelected(null);
    setGuide(null);
    setNotice(solution || hint ? null : strings.review.drillGoal);
    setHint(hint ?? null);
    if (hint || solution) setHints(n => n + 1);
    firstMove.current = !shuffle;
    if (!shuffle) track('stage_start', { stage: stage.id, source: 'review' });
  };

  // 가이드 손가락 위치: 추천 기물 → (그 기물을 고르면) 도착 칸. 다른 기물을 고르면 숨김
  const pickedGuidePiece = !!guideMove && selected?.r === guideMove.fromR && selected?.c === guideMove.fromC;
  const hintSelected = !!hint && selected?.r === hint.fromR && selected?.c === hint.fromC;
  const pointer = hint
    ? hintSelected ? { r: hint.toR, c: hint.toC } : { r: hint.fromR, c: hint.fromC }
    : guideMove
    ? pickedGuidePiece
      ? { r: guideMove.toR, c: guideMove.toC }
      : selected
        ? null
        : { r: guideMove.fromR, c: guideMove.fromC }
    : null;
  const guideText = game.isGameOver
    ? null
    : guide === 'done'
      ? strings.guide.done
      : guideMove
        ? guide === 'move'
          ? pickedGuidePiece
            ? strings.guide.moveTarget
            : strings.guide.movePiece
          : pickedGuidePiece
            ? strings.guide.captureTarget
            : strings.guide.capturePiece
        : null;

  const line = battleText(
    strings,
    battleEvent({
      vsAi: true,
      status: game.status,
      lastMover: game.lastMover,
      lastCaptured: game.lastCaptured,
      lastPromoted: game.lastPromoted,
      winner: game.isGameOver ? game.result?.winner ?? null : null,
      isGameOver: game.isGameOver,
    }),
    true,
    opponentName
  );

  // 처음 한 수를 두기 전에는 공략을 알려 준다. 첫 배틀 가이드와 힌트가 우선이다.
  const response = record && !fromReview && (shuffle || rewinds > 0 || entry === 'next' || entry === 'skins')
    ? '“' + rivalLine(strings, opponent.index, record) + '”' : null;
  let opening = game.lastMove ? null : response ??
    (shufflePractice ? strings.rivalry.practice : shuffle ? strings.stickers.shuffleGoal : strings.tactics.tips[stage.ai.style]);
  if (collectionGoal && !rewinds && !game.lastMove) opening = goldGoalText(strings, collectionGoal, progress);
  // 기록 도전 첫 판에만 표시한다. 별 둘에 도전해도 별 셋을 딸 기회가 먼저 온다.
  const goldAttempt = isRecordEntry(entry) && !rewinds && lastStarStage(progress.campaign, stage.world)?.id === stage.id;
  if (isRecordEntry(entry) && !rewinds && !game.lastMove && !undos && !hints) {
    const pick = stageStarChallenge(stage, progress.campaign, progress.bestMoves);
    const goalText = goldAttempt ? strings.stickers.nextStar(stage.par, 3)
      : !pick ? strings.campaign.retryBest(progress.bestMoves[stage.id])
      : pick.stars === 2 ? strings.stickers.bothGoals(stage.par, pick.target)
      : strings.stickers.nextStar(pick.target, pick.stars);
    opening = goalText + '\n' + strings.stickers.noHelp;
  }
  if (photoRun && !latest.photoRecords[skin] && !fromReview && !game.lastMove && !hints && !undos) {
    opening = strings.skins.photoRecord + '\n' + strings.stickers.noHelp;
  }
  if (best !== undefined && !game.lastMove) {
    const target = rematchTarget(best);
    opening = (target < best ? strings.campaign.beatBest(best, target) : strings.campaign.retryBest(best))
      + '\n' + strings.stickers.noHelp;
  }
  // 바로 끝나지 않는 수는 다음 내 수를 두기 전까지만 표시한다. 체크와 응수 대사는 가리지 않는다.
  const repeatedPiece = !fromReview && !helped && !game.isGameOver && practiced?.moveNumber === game.blueMoves
    ? replayedMove(practiced, game) : null;
  const atRetryPoint = !fromReview && (revenge || practiced) && retryPoint && game.canPlayerMove && !undos && !hints &&
    matchesReviewPosition(retryPoint, game.board, game.blueMoves + 1);
  const reminder = atRetryPoint && !game.checkedKing && game.drawRemaining > 8
    ? practiced ? strings.review.familiar : strings.review.retryPoint
    : null;
  // 동률 기회를 넘긴 직후 한 차례만 안내한다. 체크와 무승부 경고, 기물 변화는 그대로 알린다.
  const crownReminder = streak === CROWN_STREAK - 1 && game.blueMoves === best && game.canPlayerMove &&
    !game.checkedKing && game.drawRemaining > 8 && !game.lastCaptured && !game.lastPromoted
    ? strings.rivalry.crownStillOn : null;
  const commentary = game.isGameOver
    ? game.result?.drawReason ? strings.endings[game.result.drawReason] : line
    : game.drawRemaining <= 8 ? strings.endings.warning(game.drawRemaining, game.drawCanReset) : line;
  const earlierMove = win && !fromReview && win.before.rivals[stage.id]?.last === 'lose'
    ? practiceReplay(practiced, game, helped) : undefined;
  const drill = review.drill;
  const compactResult = compact && (!!drill || shuffle);
  // 별 둘을 새로 따면서 별 셋을 한 수 차로 놓쳤다면 방금 판의 연습을 우선한다.
  const nextPick = win && !drill && isRecordEntry(entry) && !shuffle && !fromReview && !hints && !undos
    ? followupStarChallenge(stage, win.before, win.after, stageLimit) : null;
  // 메달 재대결도 수집을 완성할 수 있지만 임시 스킨으로 다른 상대를 추천하지 않는다.
  const collection = win && !fromReview
    ? victoryCollection(win, stage.world, stageLimit, shuffle && !isMedalEntry(entry)) : null;
  const crownRun = win && !fromReview && shuffle && isCrownEntry(entry) ? followupCrownRun(win, stage, stageLimit) : null;
  const continueCrown = win && !fromReview && shuffle && win.after.rivals[stage.id]?.crownOrder === order;
  const medalOffer = win && !fromReview ? lastMedalChallenge(win.after, stageLimit) ??
    (isMedalChallenge(entry) ? followupMedalChallenge(win, skin, stageLimit) : null) : null;
  const debut = win && shuffle && !fromReview && !medalOffer && !isMedalEntry(entry) && !recordRun
    ? groveDebut(win, stageLimit) : null;
  const challengeOffer = (match: ReturnType<typeof medalChallenge>) => match ? {
    skin: match.skin, opponent: match.stage.id, play: () => router.replace({
      pathname: '/campaign/[stage]', params: { stage: match.stage.id, entry: 'medal-challenge', skin: match.skin },
    }),
  } : undefined;
  const photoOffer = win && win.after.photoStars.length > win.before.photoStars.length
    ? nextPhotoMatch(win.after, stageLimit) : null;
  const reviewLink = { label: strings.review.open, onPress: review.open };
  const stageList = { label: strings.campaign.list, onPress: () => router.dismissTo('/campaign') };
  const warmup = {
    label: strings.campaign.practiceFirst,
    onPress: () => {
      const round = stage.id + (record?.losses ?? 0) + (record?.draws ?? 0);
      const id = warmupNumber(progress.practice, AVAILABLE_PUZZLES, round);
      router.replace({ pathname: '/practice/[id]', params: { id, fromStage: String(stage.id) } });
    },
  };

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, compact && styles.compact]}>
      <Stack.Screen options={{ title: shufflePractice ? strings.review.shufflePractice : shuffle ? strings.stickers.rematch
        : goldAttempt ? strings.league.capsule(stage.world) + ' · ' + strings.league.goldBadge
        : strings.league.stageLabel(stage.world, stageInCapsule(stage)) }} />
      <View style={column}>
        <TeamPanel
          compact={compact}
          side="b"
          avatar={opponent.avatar}
          name={opponentName}
          detail={strings.league.level(opponent.level)}
          tag={<RivalTag kind={stage.ai.style} onPress={() => setShowTactics(true)}
            disabled={showIntro || !game.canPlayerMove || !!evolving} />}
          power={powerOf(game.board, 'b')}
          maxPower={maxPower.b}
          active={game.turn === 'b' && !game.isGameOver}
        />
      </View>

      <ChessBoard
        key={rewinds}
        board={game.board}
        sideToMove={game.turn}
        interactive={game.canPlayerMove && !showIntro}
        lastMove={game.lastMove}
        checkedKing={game.checkedKing}
        onMove={handleMove}
        pointer={pointer}
        onSelect={setSelected}
      />

      <View style={column}>
        <TeamPanel
          compact={compact}
          side="w"
          avatar="wK"
          name={teamName}
          detail={recordBadge ? undefined : moveCount}
          powerTag={streak > 0 ? <CrownMeter streak={streak} /> : repeatedPiece ? (
            <View accessible accessibilityLiveRegion="polite" accessibilityLabel={strings.review.repeatedMove} style={styles.repeated}>
              <PieceImage piece={repeatedPiece} size={16} />
              <Text style={styles.repeatedText}>✓ {strings.review.repeatedMove}</Text>
            </View>
          ) : undefined}
          tag={goal || earnedStars > 0 ? (<>
            {recordBadge}
            <View accessible accessibilityLabel={goal ? strings.battle.goalHint(goal.stars, goal.remaining) : undefined}
              style={[styles.goal, goal?.remaining === 1 && styles.lastChance, !goal && styles.earned]}>
              <Text style={[styles.goalText, compact && styles.smallGoal, goal?.remaining === 1 && styles.lastChanceText]}>
                {goal ? strings.battle.goal(goal.stars, goal.remaining) : '★'.repeat(earnedStars)}
              </Text>
            </View>
          </>) : recordBadge || undefined}
          power={powerOf(game.board, 'w')}
          maxPower={maxPower.w}
          active={game.turn === 'w' && !game.isGameOver}
        />
        <DialogBox compact={compact} text={hint ? (hintSelected ? strings.campaign.hintTarget : strings.campaign.hintPiece)
          : notice ?? guideText ?? reminder ?? opening ?? crownReminder ?? commentary} />
        <GameControls
          hint={{
            label: shuffle ? strings.daily.hint : strings.campaign.hint,
            disabled: !game.canPlayerMove || showIntro || !!hint,
            onPress: () => {
              const move = suggestedBlueMove(game.board);
              if (!move) return;
              if (!shufflePractice) track('stage_hint', { stage: stage.id, shuffle });
              setHint(move);
              setHints(n => n + 1);
              setGuide(null);
              setNotice(null);
            },
          }}
          canUndo={game.canUndo}
          onUndo={() => {
            clearTimeout(evolveTimer.current);
            setHint(null);
            setSelected(null);
            game.undo();
            if (!shuffle && undos === 0) setNotice(strings.campaign.undoNotice);
            setUndos(n => n + 1);
            if (!shufflePractice) track('undo', { screen: 'stage' });
          }}
          restartLabel={shufflePractice ? strings.review.realMatch : undefined}
          onRestart={() => restart()}
        />
      </View>

      <BattleIntro
        visible={showIntro}
        stage={stage}
        record={record}
        bestMoves={progress.bestMoves[stage.id]}
        onStart={() => setShowIntro(false)}
      />
      <EvolutionOverlay side={evolving} onClose={() => setEvolving(null)} />
      {showTactics && <RivalTactics kind={stage.ai.style} onClose={() => setShowTactics(false)} />}

      {won && win ? (
        <LeagueVictory
          visible={resultReady && !evolving && !hideResult && !review.hideResult}
          stage={stage} next={nextStage} demoEnd={!!nextStage && nextStage.id > DEMO_STAGES && !FULL_GAME}
          equipment={equipment}
          win={win} stars={earnedStars} moves={game.result?.blueMoves ?? 0} helped={helped}
          practiceTurn={earlierMove?.moveNumber}
          practicedPiece={matchedPractice(practiced, winningMove(game), game.blueMoves, fromReview || helped)}
          rematch={recordRun && !fromReview ? {
            photoRun,
            previous: bestForBoard(win.before), best: bestForBoard(win.after), onRetry: () => restart(),
            target: recordTarget, practice: drill?.kind === 'record' ? drill.open : undefined,
          } : undefined}
          shuffle={shuffle} fromReview={fromReview} onShuffle={() => restart('shuffle')} onRetry={() => restart('league')}
          onSkins={(preview, photo) => router.replace({ pathname: '/skins', params: { preview, ...(photo && { photo: '1' }) } })}
          medalOffer={challengeOffer(medalOffer)} groveOffer={challengeOffer(debut)}
          photoOffer={photoOffer ? { skin: photoOffer.skin, opponent: photoOffer.stage.id, play: () => router.replace({
            pathname: '/campaign/[stage]', params: { stage: photoOffer.stage.id, entry: 'medal', skin: photoOffer.skin },
          }) } : undefined}
          onStarDrill={drill?.kind === 'star' ? drill.open : undefined} onReview={review.open} onFinish={review.openFinish}
          onShare={openShare} onAlbum={() => router.dismissTo('/campaign')}
          nextChallenge={nextPick ? { pick: nextPick, onPress: () => router.replace({
            pathname: '/campaign/[stage]', params: { stage: nextPick.stage.id, entry: 'best-next' },
          }) } : undefined}
          collection={collection} crownRun={crownRun}
          onContinueCrown={continueCrown ? () => {
            setContinuedOrder(order);
            restart();
          } : undefined}
          onCollect={id => {
            if (id === stage.id) restart('shuffle');
            else router.replace({ pathname: '/campaign/[stage]', params: { stage: id, entry: crownRun ? 'crown-next' : 'album-next' } });
          }}
          onNext={() => {
            if (!nextStage) return;
            if (nextStage.id > DEMO_STAGES && !FULL_GAME) router.replace(`/campaign/${nextStage.id}`);
            else router.replace({ pathname: '/campaign/[stage]', params: { stage: nextStage.id, entry: 'next' } });
          }}
        />
      ) : game.isGameOver ? (
        <ResultModal
          visible={(!won || shufflePractice) && resultReady && !evolving && !review.hideResult}
          compact={compactResult}
          art={<MascotFace mood={won ? 'happy' : game.result?.winner ? 'sad' : 'thinking'} size={compactResult ? 74 : 100} />}
          title={won ? strings.review.practiceWon : game.result?.winner ? strings.campaign.failed : strings.result.draw}
          detail={won ? strings.battle.movesUsed(game.blueMoves) : drill?.missedMate ? strings.review.missedMate(drill.moveNumber)
            : drill ? strings.review.turningPoint(drill.moveNumber) : game.result?.drawReason
            ? strings.endings[game.result.drawReason] : shuffle ? undefined : strings.campaign.lossHelp}
          extra={(
            <View style={styles.outcome}>
              {record && <Text style={styles.record}>{fromReview ? strings.rivalry.practice : opponentName + ' · ' + scoreLine(strings, record)}</Text>}
              {shufflePractice && !won && practiceStart && (
                <GameButton label={strings.review.drillTitle(practiceStart.position.blueMoves + 1)}
                  variant="mint" size="sm" onPress={() => resumeReview(practiceStart)} />
              )}
              {drill ? (
                <GameButton label={strings.review.drill} variant="mint" size="sm" onPress={drill.open} />
              ) : !shuffle && <GameButton {...warmup} variant="white" size="sm" />}
            </View>
          )}
          primary={shuffle ? <ShuffleRetryButton order={backRankOrder(openingBoard)} onPress={() => restart()}
            label={shufflePractice ? strings.rivalry.revenge : undefined} />
            : { label: record?.last === 'lose' ? strings.rivalry.revenge : strings.campaign.retry, onPress: () => restart() }}
          secondary={shuffle ? { label: strings.stickers.again, onPress: () => restart('shuffle') } : stageList}
          link={shuffle ? [stageList, reviewLink] : drill ? [warmup, reviewLink] : review.canOpen ? reviewLink : undefined}
        />
      ) : null}

      {review.data?.finish ? (
        <WinningMove {...review.data.finish} practice={earlierMove} after={review.data.finalBoard} onClose={review.close}
          highlight={win?.after.highlights[0]} onRematch={() => restart('same', { fromPuzzle: true })}
          onProgress={updated => setWin(current => current && ({
            ...current, after: { ...current.after, highlights: current.after.highlights.map(item =>
              item.position === updated.position ? updated : item) },
          }))} />
      ) : <ReviewSheet
        visible={!!review.data}
        timeline={review.data?.timeline ?? []}
        finalBoard={review.data?.finalBoard ?? game.board}
        source="stage"
        shuffle={shuffle}
        drill={review.data?.drill}
        onNext={practiced => restart('same', { practiced })}
        onRetry={won || (shuffle && game.result?.winner !== 'b') ? undefined : (point, solution) => {
          const start = reviewStartAt(game.history, point.index);
          if (start) resumeReview(start, solution ? { solution } : { hint: point.best });
        }}
        onClose={review.close}
      />}

      {sharing && (
        <ShareCardModal
          visible
          onClose={closeShare}
          content={sharing}
          onCopied={sharing.kind === 'badge' && sharing.stickers ? undefined : () => {
            closeShare();
            setNotice(strings.daily.copied);
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  goal: { backgroundColor: palette.sun, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10 },
  goalText: { color: palette.ink, fontSize: 13 },
  smallGoal: { fontSize: 12 },
  lastChance: { backgroundColor: palette.ink },
  lastChanceText: { color: palette.sun },
  earned: { backgroundColor: palette.mint },
  repeated: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 8, paddingHorizontal: 5, backgroundColor: palette.mint },
  repeatedText: { fontSize: 12, lineHeight: 15 },
  outcome: { marginTop: 8, gap: 8 },
  record: { fontSize: 16, textAlign: 'center', color: palette.ink },
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  compact: { paddingTop: 3, paddingBottom: 6 },
  compactColumn: { paddingHorizontal: 8, gap: 6 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
});
