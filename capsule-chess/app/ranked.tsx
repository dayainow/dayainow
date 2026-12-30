import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../src/analytics';
import { ChessBoard } from '../src/components/ChessBoard';
import { EvolutionOverlay } from '../src/components/EvolutionOverlay';
import { ResultModal } from '../src/components/ResultModal';
import { ReviewSheet, useReview } from '../src/components/ReviewSheet';
import { INITIAL_BOARD, type Move } from '../src/engine/chessEngine';
import { shuffledBoard } from '../src/engine/shuffle';
import { feedback } from '../src/feedback/feedback';
import { battleText } from '../src/game/battleText';
import { battleEvent } from '../src/game/commentary';
import { powerOf } from '../src/game/material';
import {
  type Opponent,
  type RankedOutcome,
  SHUFFLE_FROM,
  nextTier,
  rankedPreview,
  seasonNumber,
  tierFor,
  tierProgress,
} from '../src/game/ranked';
import { useChessGame } from '../src/game/useChessGame';
import { useStrings } from '../src/i18n/LanguageProvider';
import { type Progress, applySeason, emptyProgress, isRankedUnlocked, loadLatestProgress, recordRankedResult, recordStat } from '../src/storage/progress';
import { palette } from '../src/theme';
import { Chip } from '../src/ui/Chip';
import { DialogBox } from '../src/ui/DialogBox';
import { GameButton } from '../src/ui/GameButton';
import { Panel } from '../src/ui/Panel';
import { PieceImage } from '../src/ui/PieceImage';
import { TeamPanel } from '../src/ui/TeamPanel';
import { Text } from '../src/ui/Text';
import { TierBadge } from '../src/ui/TierBadge';
import { fonts } from '../src/ui/fonts';
import { useLocalDay } from '../src/utils/useLocalDay';
import { useDelayedFlag } from '../src/ui/useDelayedFlag';

const MAX_POWER = powerOf(INITIAL_BOARD, 'w');
const EVOLVE_DELAY = 420;
const RESULT_DELAY_MS = 1100; // 체크메이트 도장을 보고 나서 결과 창

type Match = { opponent: Opponent; shuffle: boolean; revenge: boolean; over: boolean; gameNumber: number };
type MatchResult = { outcome: RankedOutcome; before: number; after: number; canReview: boolean; comeback: boolean };

// 캡슐 랭크: 로비(티어·점수·다음 상대) ↔ 랭크전 한 판. 무르기 없이, 결과에 따라 점수가 오르내림
export default function RankedScreen() {
  const strings = useStrings();
  const compact = useWindowDimensions().height < 660;
  const column = [styles.column, compact && styles.compactColumn];
  const tierName = (rating: number) => strings.ranked.tiers[tierFor(rating).id];
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [loaded, setLoaded] = useState(false);
  const [roll, setRoll] = useState(() => Math.random());
  const [match, setMatch] = useState<Match | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [evolving, setEvolving] = useState<'w' | 'b' | null>(null);
  const evolveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const game = useChessGame({ ai: match && !match.over ? match.opponent.ai : null });
  const review = useReview(game, { drillOnLoss: true });
  const resultReady = useDelayedFlag(!!match?.over && !!result, game.isGameOver ? RESULT_DELAY_MS : 0);

  // 시즌이 바뀌었으면 첫 판을 두기 전에도 바뀐 점수를 보여 줌 (저장은 첫 판 결과와 함께)
  const season = useLocalDay().slice(0, 7);
  const ranked = applySeason(progress.ranked, season);
  const newSeason = progress.ranked.season !== null && progress.ranked.season !== season;
  const unlocked = isRankedUnlocked(progress);
  const tier = tierFor(ranked.rating);
  const next = nextTier(ranked.rating);
  const { opponent, gain, winRating, promotion, shuffle, revenge } = rankedPreview(ranked.rating, ranked.games, roll, ranked.lastDefeat);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadLatestProgress().then(saved => {
        if (!active) return;
        setProgress(saved);
        setLoaded(true);
      });
      return () => { active = false; };
    }, [])
  );

  useEffect(() => () => clearTimeout(evolveTimer.current), []);

  const finish = (outcome: RankedOutcome) => {
    if (!match || match.over) return;
    // 이전 결과는 창이 닫히는 동안 유지하고 다음 결과를 기록할 때 비운다.
    setResult(null);
    setMatch({ ...match, over: true });
    const resigned = !game.isGameOver;
    recordRankedResult(match.opponent.rating, outcome, { resigned }).then(({ before, after, progress: saved }) => {
      // 저장된 점수와 누적 판수로 다음 판을 준비한다. 복기·로비 복귀 때는 다시 뽑지 않는다.
      setProgress(saved);
      setRoll(Math.random());
      setResult({ outcome, before, after, canReview: review.canOpen, comeback: match.revenge && outcome === 'win' });
      track('ranked_end', { result: outcome, before, after, resigned, revenge: match.revenge });
    });
    if (outcome === 'win') feedback.win();
    else if (outcome === 'loss') feedback.lose();
    else feedback.clear();
  };

  // 판이 끝나면 결과 기록 (체크메이트·무승부)
  useEffect(() => {
    if (!game.isGameOver || !match || match.over) return;
    const winner = game.result?.winner;
    finish(winner === 'w' ? 'win' : winner === 'b' ? 'loss' : 'draw');
  }, [game.isGameOver]);

  const startMatch = () => {
    if (match && !match.over) return;
    clearTimeout(evolveTimer.current);
    review.reset();
    setConfirmResign(false);
    setMatch({ opponent, shuffle, revenge, over: false, gameNumber: ranked.games + 1 });
    game.reset(shuffle ? shuffledBoard() : INITIAL_BOARD);
    track('ranked_start', { rating: ranked.rating, opponent: opponent.rating, shuffle, revenge });
  };

  const backToLobby = () => {
    setResult(null);
    setMatch(null);
    review.reset();
  };

  const resign = () => {
    if (!confirmResign) return setConfirmResign(true);
    setConfirmResign(false);
    finish('loss');
  };

  // 내 폰이 끝 줄에 닿으면 진화 연출
  const handleMove = (move: Move) => {
    const mover = game.board[move.fromR][move.fromC];
    game.move(move);
    setConfirmResign(false);
    if (mover === 'wP' && move.toR === 0) {
      evolveTimer.current = setTimeout(() => {
        setEvolving('w');
        recordStat('evolutions');
      }, EVOLVE_DELAY);
    }
  };

  if (!loaded) return <View style={styles.container} />;

  const preview = (
    <View style={[styles.preview, promotion && styles.promotion]}>
      <View style={styles.opponentRow}>
        <View style={styles.opponentAvatar}>
          <PieceImage piece={opponent.avatar} size={40} />
        </View>
        <View style={styles.opponentBody}>
          <Text style={[styles.opponentLabel, revenge && styles.revengeLabel]}>
            {revenge ? strings.rivalry.revenge : strings.ranked.nextOpponent}
          </Text>
          <View style={styles.opponentInfo}>
            <Text style={styles.opponentName}>{strings.ranked.opponentName(tierName(opponent.rating))}</Text>
            <Text style={styles.opponentRating}>{opponent.rating}</Text>
          </View>
        </View>
      </View>
      <Text style={styles.winTarget}>
        {promotion ? strings.ranked.ifPromoted(strings.ranked.tiers[promotion], gain) : strings.ranked.ifWin(winRating, gain)}
      </Text>
    </View>
  );

  if (!match) {
    return (
      <SafeAreaView edges={['bottom']} style={styles.container}>
        <ScrollView style={styles.scroll} contentContainerStyle={[styles.lobby, compact && styles.compactLobby]} showsVerticalScrollIndicator={false}>
          <Panel style={[styles.tierCard, compact && styles.compactCard]}>
            <View style={[styles.tierHeading, compact && styles.compactHeading]}>
              <TierBadge tier={tier.id} size={compact ? 64 : 104} dim={!unlocked} />
              <Text style={[styles.tierName, compact && styles.smallName]}>{strings.ranked.tiers[tier.id]}</Text>
              <Text style={[styles.rating, compact && styles.smallRating]}>{ranked.rating}</Text>
            </View>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.round(tierProgress(ranked.rating) * 100)}%`, backgroundColor: tier.color }]} />
            </View>
            <Text style={styles.muted}>
              {next ? strings.ranked.toNext(next.min - ranked.rating, strings.ranked.tiers[next.id]) : strings.ranked.topTier}
            </Text>
            <View style={styles.chips}>
              <Chip label={strings.ranked.season(seasonNumber(season))} />
              <Chip label={strings.ranked.record(ranked.wins, ranked.losses, ranked.draws)} />
              <Chip label={strings.ranked.seasonBest(tierName(ranked.seasonPeak))} color={palette.sunLight} />
            </View>
            {newSeason ? (
              <Text style={styles.seasonNote}>
                {strings.ranked.newSeason}
                {progress.ranked.rating !== ranked.rating ? `  ${progress.ranked.rating} → ${ranked.rating}` : ''}
              </Text>
            ) : null}
          </Panel>

          {unlocked ? (
            <>
              <Panel>{preview}</Panel>
              <Text style={styles.shuffleNote}>{shuffle ? strings.ranked.shuffleOn : strings.ranked.shuffleLater}</Text>
              <GameButton label={strings.ranked.start} onPress={startMatch} />
              <Text style={styles.rules}>{strings.ranked.rules}</Text>
            </>
          ) : (
            <>
              <Text style={styles.rules}>{strings.ranked.locked}</Text>
              <GameButton label={strings.ranked.toLeague} onPress={() => router.replace('/campaign')} variant="blue" />
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    );
  }

  const line = match.revenge && !game.lastMove ? strings.rivalry.challenge : battleText(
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
    strings.ranked.opponentName(tierName(match.opponent.rating))
  );
  const crossedShuffle = result && result.before < SHUFFLE_FROM && result.after >= SHUFFLE_FROM;
  const tierChanged = result && tierFor(result.after).id !== tierFor(result.before).id;
  const drill = review.drill;
  const reviewLink = { label: strings.review.open, onPress: review.open };
  // 무승부로 끝난 판은 결과 창에서도 이유를 알려 줌
  const drawReason = result?.outcome === 'draw' ? game.result?.drawReason : undefined;

  return (
    <SafeAreaView edges={['bottom']} style={[styles.container, compact && styles.compact]}>
      {/* 직전 판의 진화로 늘어난 전력을 새 판의 피해로 표시하지 않도록 팀과 판을 함께 초기화한다. */}
      <View style={column}>
        <TeamPanel
          key={match.gameNumber}
          side="b"
          compact={compact}
          avatar={match.opponent.avatar}
          name={strings.ranked.opponentName(tierName(match.opponent.rating))}
          detail={`${match.opponent.rating}`}
          power={powerOf(game.board, 'b')}
          maxPower={MAX_POWER}
          active={game.turn === 'b' && !game.isGameOver}
        />
      </View>

      <ChessBoard
        key={match.gameNumber}
        board={game.board}
        sideToMove={game.turn}
        interactive={game.canPlayerMove && !match.over}
        lastMove={game.lastMove}
        checkedKing={game.checkedKing}
        onMove={handleMove}
      />

      <View style={column}>
        <TeamPanel
          key={match.gameNumber}
          side="w"
          compact={compact}
          avatar="wK"
          name={strings.battle.me}
          detail={`${ranked.rating}${match.shuffle ? ' · 🔀' : ''}`}
          power={powerOf(game.board, 'w')}
          maxPower={MAX_POWER}
          active={game.turn === 'w' && !game.isGameOver}
        />
        <DialogBox
          compact={compact}
          text={
            game.isGameOver && game.result?.drawReason
              ? strings.endings[game.result.drawReason]
              : !game.isGameOver && !match.over && game.drawRemaining <= 8
                ? strings.endings.warning(game.drawRemaining, game.drawCanReset)
                : line
          }
        />
        <GameButton
          label={confirmResign ? strings.ranked.resignConfirm : strings.ranked.resign}
          onPress={resign}
          variant={confirmResign ? 'red' : 'white'}
          size="sm"
          disabled={match.over}
        />
      </View>

      <EvolutionOverlay side={evolving} onClose={() => setEvolving(null)} />

      <ResultModal
        visible={match.over && resultReady && !evolving && !review.hideResult}
        art={<TierBadge tier={tierFor(result?.after ?? ranked.rating).id} size={compact ? 62 : 92} />}
        celebrate={result?.outcome === 'win'}
        title={result?.comeback ? strings.rivalry.comeback : strings.ranked[result?.outcome ?? 'draw']}
        detail={result ? strings.ranked.change(result.before, result.after) : undefined}
        detailColor={result && result.after >= result.before ? palette.mintDark : palette.redDark}
        extra={
          result ? (
            <View style={styles.extra}>
              {drawReason ? <Text style={styles.extraText}>{strings.endings[drawReason]}</Text> : null}
              {tierChanged ? (
                <Text style={styles.extraTitle}>
                  {result.after > result.before ? strings.ranked.tierUp(tierName(result.after)) : strings.ranked.tierDown(tierName(result.after))}
                </Text>
              ) : null}
              {crossedShuffle ? <Text style={styles.extraText}>{strings.ranked.shuffleUnlocked}</Text> : null}
              {newSeason ? <Text style={styles.extraText}>{strings.ranked.season(seasonNumber(season))} · {ranked.rating}</Text> : null}
              {preview}
            </View>
          ) : undefined
        }
        primary={{ label: strings.ranked.next, onPress: startMatch }}
        secondary={{ label: strings.ranked.lobby, onPress: backToLobby }}
        link={drill ? [{ label: strings.review.drill, onPress: drill.open }, reviewLink] : result?.canReview ? reviewLink : undefined}
      />

      <ReviewSheet
        visible={!!review.data}
        timeline={review.data?.timeline ?? []}
        finalBoard={review.data?.finalBoard ?? game.board}
        source="ranked"
        drill={review.data?.drill}
        onNext={startMatch}
        onClose={review.close}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  compact: { paddingTop: 3, paddingBottom: 6 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
  compactColumn: { paddingHorizontal: 8, gap: 6 },
  scroll: { alignSelf: 'stretch' },
  compactLobby: { paddingVertical: 6, gap: 8 },
  lobby: { flexGrow: 1, justifyContent: 'center', alignSelf: 'center', width: '100%', maxWidth: 460, paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  tierCard: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14, gap: 6 },
  compactCard: { paddingVertical: 8, paddingHorizontal: 10, gap: 4 },
  tierHeading: { alignItems: 'center', gap: 6 },
  compactHeading: { flexDirection: 'row', gap: 10 },
  tierName: { fontSize: 28 },
  smallName: { fontSize: 21, flexShrink: 1 },
  rating: { fontSize: 40, fontFamily: fonts.number, lineHeight: 46 },
  smallRating: { fontSize: 30, lineHeight: 36 },
  bar: { alignSelf: 'stretch', height: 16, borderRadius: 8, borderWidth: 2.5, borderColor: palette.ink, backgroundColor: palette.white, overflow: 'hidden' },
  barFill: { height: '100%' },
  muted: { fontSize: 14, color: palette.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  seasonNote: { fontSize: 15, textAlign: 'center', color: palette.mintDark },
  preview: { alignSelf: 'stretch', padding: 10, gap: 6, backgroundColor: palette.panelInner, borderRadius: 14 },
  promotion: { backgroundColor: palette.sunLight },
  opponentRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  opponentAvatar: { width: 48, height: 48, borderRadius: 14, borderWidth: 2, borderColor: palette.ink, backgroundColor: palette.redLight, alignItems: 'center', justifyContent: 'center' },
  opponentBody: { flexShrink: 1, gap: 1 },
  opponentLabel: { fontSize: 13, color: palette.inkSoft },
  revengeLabel: { alignSelf: 'flex-start', backgroundColor: palette.ink, color: palette.sunLight, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 2 },
  opponentInfo: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 8 },
  opponentName: { fontSize: 17, flexShrink: 1 },
  opponentRating: { fontSize: 18, fontFamily: fonts.number, color: palette.redDark },
  winTarget: { fontSize: 16, color: palette.mintDark, textAlign: 'center' },
  shuffleNote: { fontSize: 14, color: palette.inkSoft, textAlign: 'center' },
  rules: { fontSize: 13, color: palette.inkSoft, textAlign: 'center' },
  extra: { alignSelf: 'stretch', alignItems: 'center', gap: 6, marginTop: 10 },
  extraTitle: { fontSize: 19, textAlign: 'center' },
  extraText: { fontSize: 14, color: palette.inkSoft, textAlign: 'center' },
});
