import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../../src/analytics';
import { DemoGate } from '../../src/demo/DemoGate';
import { AVAILABLE_PUZZLES, DEMO_STAGES, FULL_GAME } from '../../src/demo/edition';
import { warmupNumber } from '../../src/puzzles/practice';
import { canRematchHighlight, closeRematchTarget, rematchTarget, shuffleBest } from '../../src/puzzles/highlights';
import { lastStarStage, newBadge, newGoldBadge, opponentFor, stageInCapsule } from '../../src/campaign/league';
import { goldCollection, goldGoalText, rivalLine, scoreLine, victoryCollection, type GoldRematch } from '../../src/campaign/rivalry';
import { lastMedalChallenge, medalChallenge, medalMatch } from '../../src/campaign/skins';
import {
  type RestartMode, type Stage, buildStageBoard, followupStarChallenge, getStage, isStageUnlocked, nextStageId,
  restartStageBoard, restoreStageShuffle, stageStarChallenge, starGoal, starsFor,
} from '../../src/campaign/stages';
import { BattleIntro } from '../../src/components/BattleIntro';
import { ChessBoard } from '../../src/components/ChessBoard';
import { EvolutionOverlay } from '../../src/components/EvolutionOverlay';
import { GameControls } from '../../src/components/GameControls';
import { LeagueVictory, type LeagueWin } from '../../src/components/LeagueVictory';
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
import { type PracticedFinish, isPracticedPosition, matchedPractice, winningMove } from '../../src/game/review';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { type Progress, loadLatestProgress, recordGuideDone, recordLeagueResult, recordStat } from '../../src/storage/progress';
import { requestReviewLater } from '../../src/review';
import { palette } from '../../src/theme';
import { DialogBox } from '../../src/ui/DialogBox';
import { GameButton } from '../../src/ui/GameButton';
import { MascotFace } from '../../src/ui/MascotFace';
import { SkinContext, usePieceSkin } from '../../src/ui/PieceImage';
import { TeamPanel } from '../../src/ui/TeamPanel';
import { useDelayedFlag } from '../../src/ui/useDelayedFlag';
import { Text } from '../../src/ui/Text';

const EVOLVE_DELAY = 420; // 기물이 끝 줄에 미끄러져 도착한 뒤 진화 연출 시작
const RESULT_DELAY_MS = 1100; // 체크메이트 도장을 보고 나서 결과 창
const isRecordEntry = (entry?: string) => entry === 'best' || entry === 'best-next' || entry === 'gold';
const isMedalEntry = (entry?: string) => entry === 'medal' || entry === 'medal-challenge';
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
  if ((entry === 'album' || entry === 'revenge') && !(progress.campaign[stage.id] > 0)) return <Redirect href="/campaign" />;
  if (entry === 'revenge') {
    // 저장된 패배가 사라진 예전 링크로 다른 판을 시작하지 않는다.
    const restored = restoreStageShuffle(stage, progress.rivals[stage.id]?.lostOrder);
    return restored ? <Battle {...props} progress={progress} restored={restored} /> : <Redirect href="/campaign" />;
  }
  const pick = entry === 'album' || entry === 'album-next' ? goldCollection(progress, stage.world, stageLimit)?.next : null;
  const collectionGoal = pick?.stage.id === stage.id ? pick : undefined;
  if (entry === 'album-next' && !collectionGoal) return <Redirect href="/campaign" />;
  if (isMedalEntry(entry)) {
    const match = entry === 'medal' ? medalMatch(progress, medalSkin, stageLimit)
      : medalChallenge(progress, medalSkin, stageLimit);
    if (!match || match.stage.id !== stage.id) return <Redirect href="/skins" />;
    // 메달 도전과 재대결에서만 선택한 스킨을 쓴다. 다음 리그 대국은 원래 착용 상태로 돌아간다.
    return (
      <SkinContext.Provider value={{ skin: match.skin, setSkin: () => {} }}>
        <Battle {...props} progress={progress} />
      </SkinContext.Provider>
    );
  }
  return <Battle {...props} progress={progress} collectionGoal={collectionGoal} />;
}

function Battle({ stage, quickStart, entry, progress, collectionGoal, restored, puzzleStart = false }: BattleProps & {
  progress: Progress; collectionGoal?: GoldRematch; restored?: ReturnType<typeof buildStageBoard>;
  puzzleStart?: boolean;
}) {
  const strings = useStrings();
  const { width, height } = useWindowDimensions();
  const compact = height < 660 || width < 360;
  const column = [styles.column, compact && styles.compactColumn];
  const [shuffle, setShuffle] = useState(!!restored || entry === 'album' || entry === 'album-next' || isMedalEntry(entry));
  const [initialBoard] = useState(() => restored ?? buildStageBoard(stage, shuffle));
  // 앨범에서 처음 시작한 판은 제외하고, 승리 화면에서 다른 상대에게 둔 첫 수만 센다.
  const followup = useRef<'next' | 'shuffle' | 'retry' | undefined>(
    entry === 'next' || entry === 'best-next' || entry === 'album-next' ? 'next' : undefined);
  const game = useChessGame({ initialBoard, ai: stage.ai });
  // 같은 화면에서 여러 번 섞어도 이번 판의 첫 수 직전 배치를 사용한다.
  const openingBoard = game.history[0]?.board ?? game.board;
  const [win, setWin] = useState<LeagueWin | null>(null);
  const [latest, setLatest] = useState(progress);
  const record = latest.rivals[stage.id];
  const [puzzleRun, setPuzzleRun] = useState(puzzleStart);
  const [practiced, setPracticed] = useState<PracticedFinish>();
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
  const bestForBoard = (saved: Progress) => shuffle
    ? shuffleBest(saved.highlights, stage.id, backRankOrder(openingBoard)) : saved.bestMoves[stage.id];
  const best = puzzleRun && !fromReview && !undos && !hints && !game.isGameOver ? bestForBoard(latest) : undefined;
  const target = best !== undefined ? rematchTarget(best) : undefined;
  // 마지막 기회에 이긴 판은 다음 목표로 넘어가지 않고 결과 창과 같은 별을 표시한다.
  const goal = shuffle || game.isGameOver ? null : starGoal(stage, game.blueMoves, undos + hints);
  const earnedStars = !shuffle && game.isGameOver && game.result?.winner === 'w'
    ? starsFor(stage, game.result.blueMoves, undos + hints) : 0;
  const starPar = earnedStars === 2 && !fromReview && undos + hints === 0
    && game.blueMoves === stage.par + 1 && win?.after.campaign[stage.id] === 2 ? stage.par : undefined;
  const recordTarget = win && puzzleRun && !fromReview && won
    ? closeRematchTarget(bestForBoard(win.before), game.blueMoves, undos + hints > 0) : undefined;
  const review = useReview(game, { drillOnLoss: !fromReview, starPar, recordTarget });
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
      outcome, stars: earnedStars, shuffle, fromReview, skin, moves: game.result.blueMoves, helped: undos + hints > 0,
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
  const restart = (mode: RestartMode = 'same', options?: { fromPuzzle?: boolean; practiced?: PracticedFinish }) => {
    const mix = mode === 'same' ? shuffle : mode === 'shuffle';
    setPuzzleRun(!!options?.fromPuzzle || (puzzleRun && mode !== 'shuffle' && mix === shuffle));
    setPracticed(options?.practiced);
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
    setPracticed(undefined);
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
  if (best !== undefined && target !== undefined && !game.lastMove) {
    opening = (target < best ? strings.campaign.beatBest(best, target) : strings.campaign.retryBest(best))
      + '\n' + strings.stickers.noHelp;
  }
  const familiar = revenge && practiced && game.canPlayerMove && !undos && !hints &&
    isPracticedPosition(practiced, game.board, game.blueMoves + 1);
  const commentary = game.isGameOver
    ? game.result?.drawReason ? strings.endings[game.result.drawReason] : line
    : familiar ? strings.review.familiar
    : game.drawRemaining <= 8 ? strings.endings.warning(game.drawRemaining, game.drawCanReset) : line;
  const drill = review.drill;
  const compactResult = compact && (!!drill || shuffle);
  // 별 둘을 새로 따면서 별 셋을 한 수 차로 놓쳤다면 방금 판의 연습을 우선한다.
  const nextPick = win && !drill && isRecordEntry(entry) && !shuffle && !fromReview && !hints && !undos
    ? followupStarChallenge(stage, win.before, win.after, stageLimit) : null;
  // 메달 재대결도 수집을 완성할 수 있지만 임시 스킨으로 다른 상대를 추천하지 않는다.
  const collection = win && !fromReview
    ? victoryCollection(win, stage.world, stageLimit, shuffle && !isMedalEntry(entry)) : null;
  const lastMedal = win && !fromReview && lastMedalChallenge(win.after, stageLimit);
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
          name={!shuffle && width < 420 ? strings.side.w : strings.battle.me}
          detail={strings.battle.movesUsed(game.blueMoves) + (target && game.blueMoves <= target ? ' / ' + target : '')}
          tag={goal || earnedStars > 0 ? (
            <View accessible accessibilityLabel={goal ? strings.battle.goalHint(goal.stars, goal.remaining) : undefined}
              style={[styles.goal, goal?.remaining === 1 && styles.lastChance, !goal && styles.earned]}>
              <Text style={[styles.goalText, compact && styles.smallGoal, goal?.remaining === 1 && styles.lastChanceText]}>
                {goal ? strings.battle.goal(goal.stars, goal.remaining) : '★'.repeat(earnedStars)}
              </Text>
            </View>
          ) : undefined}
          power={powerOf(game.board, 'w')}
          maxPower={maxPower.w}
          active={game.turn === 'w' && !game.isGameOver}
        />
        <DialogBox compact={compact} text={hint ? (hintSelected ? strings.campaign.hintTarget : strings.campaign.hintPiece)
          : notice ?? guideText ?? opening ?? commentary} />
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
          nextSkin={isMedalEntry(entry) ? progress.pieceSkin : undefined}
          win={win} stars={earnedStars} moves={game.result?.blueMoves ?? 0} helped={undos + hints > 0}
          practicedPiece={matchedPractice(practiced, winningMove(game), game.blueMoves, fromReview || undos + hints > 0)}
          rematch={puzzleRun && !fromReview ? {
            previous: bestForBoard(win.before), best: bestForBoard(win.after), onRetry: () => restart(),
            target: recordTarget, practice: drill?.kind === 'record' ? drill.open : undefined,
          } : undefined}
          shuffle={shuffle} fromReview={fromReview} onShuffle={() => restart('shuffle')} onRetry={() => restart('league')}
          onSkins={(preview, photo) => router.replace({ pathname: '/skins', params: { preview, ...(photo && { photo: '1' }) } })}
          lastMedal={lastMedal ? { skin: lastMedal.skin, play: () => router.replace({
            pathname: '/campaign/[stage]', params: { stage: lastMedal.stage.id, entry: 'medal-challenge', skin: lastMedal.skin },
          }) } : undefined}
          onStarDrill={drill?.kind === 'star' ? drill.open : undefined} onReview={review.open} onFinish={review.openFinish}
          onShare={openShare} onAlbum={() => router.dismissTo('/campaign')}
          nextChallenge={nextPick ? { pick: nextPick, onPress: () => router.replace({
            pathname: '/campaign/[stage]', params: { stage: nextPick.stage.id, entry: 'best-next' },
          }) } : undefined}
          collection={collection}
          onCollect={id => {
            if (id === stage.id) restart('shuffle');
            else router.replace({ pathname: '/campaign/[stage]', params: { stage: id, entry: 'album-next' } });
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
        <WinningMove {...review.data.finish} after={review.data.finalBoard} onClose={review.close}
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
  outcome: { marginTop: 8, gap: 8 },
  record: { fontSize: 16, textAlign: 'center', color: palette.ink },
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  compact: { paddingTop: 3, paddingBottom: 6 },
  compactColumn: { paddingHorizontal: 8, gap: 6 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
});
