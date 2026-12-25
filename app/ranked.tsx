import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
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
  opponentFor,
  seasonKey,
  seasonNumber,
  tierFor,
  tierProgress,
  usesShuffle,
} from '../src/game/ranked';
import { useChessGame } from '../src/game/useChessGame';
import { useStrings } from '../src/i18n/LanguageProvider';
import { type Progress, applySeason, emptyProgress, isRankedUnlocked, loadProgress, recordRankedResult, recordStat } from '../src/storage/progress';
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
import { useDelayedFlag } from '../src/ui/useDelayedFlag';

const MAX_POWER = powerOf(INITIAL_BOARD, 'w');
const EVOLVE_DELAY = 420;
const RESULT_DELAY_MS = 1100; // 체크메이트 도장을 보고 나서 결과 창

type Match = { opponent: Opponent; shuffle: boolean; over: boolean };
type MatchResult = { outcome: RankedOutcome; before: number; after: number };

// 캡슐 랭크: 로비(티어·점수·다음 상대) ↔ 랭크전 한 판. 무르기 없이, 결과에 따라 점수가 오르내림
export default function RankedScreen() {
  const strings = useStrings();
  const tierName = (rating: number) => strings.ranked.tiers[tierFor(rating).id];
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [loaded, setLoaded] = useState(false);
  const [opponent, setOpponent] = useState<Opponent | null>(null);
  const [match, setMatch] = useState<Match | null>(null);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [evolving, setEvolving] = useState<'w' | 'b' | null>(null);
  const evolveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const game = useChessGame({ ai: match && !match.over ? match.opponent.ai : null });
  const review = useReview(game);
  const resultReady = useDelayedFlag(!!result, game.isGameOver ? RESULT_DELAY_MS : 0);

  // 시즌이 바뀌었으면 첫 판을 두기 전에도 바뀐 점수를 보여 줌 (저장은 첫 판 결과와 함께)
  const season = seasonKey(new Date());
  const ranked = applySeason(progress.ranked, season);
  const newSeason = progress.ranked.season !== null && progress.ranked.season !== season;
  const unlocked = isRankedUnlocked(progress);
  const tier = tierFor(ranked.rating);
  const next = nextTier(ranked.rating);

  useFocusEffect(
    useCallback(() => {
      loadProgress().then(saved => {
        setProgress(saved);
        setLoaded(true);
      });
    }, [])
  );

  // 점수가 정해지면 그 근처의 다음 상대를 미리 골라 로비에 보여 줌
  useEffect(() => {
    if (loaded && !match) setOpponent(opponentFor(ranked.rating));
  }, [loaded, ranked.rating, match === null]);

  useEffect(() => () => clearTimeout(evolveTimer.current), []);

  const finish = (outcome: RankedOutcome) => {
    if (!match || match.over) return;
    setMatch({ ...match, over: true });
    recordRankedResult(match.opponent.rating, outcome).then(change => {
      setResult({ outcome, ...change });
      loadProgress().then(setProgress);
      track('ranked_end', { result: outcome, before: change.before, after: change.after, resigned: !game.isGameOver });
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

  // 상대를 주면 그 상대와, 아니면 로비에 보이던 상대와 시작
  const startMatch = (rival: Opponent = opponent ?? opponentFor(ranked.rating)) => {
    const shuffle = usesShuffle(ranked.rating);
    clearTimeout(evolveTimer.current);
    setResult(null);
    review.reset();
    setConfirmResign(false);
    setMatch({ opponent: rival, shuffle, over: false });
    game.reset(shuffle ? shuffledBoard() : INITIAL_BOARD);
    track('ranked_start', { rating: ranked.rating, opponent: rival.rating, shuffle });
  };

  const nextMatch = () => {
    const rival = opponentFor(ranked.rating);
    setOpponent(rival);
    startMatch(rival);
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

  if (!match) {
    return (
      <SafeAreaView edges={['bottom']} style={styles.container}>
        <ScrollView contentContainerStyle={styles.lobby} showsVerticalScrollIndicator={false}>
          <Panel style={styles.tierCard}>
            <TierBadge tier={tier.id} size={104} dim={!unlocked} />
            <Text style={styles.tierName}>{strings.ranked.tiers[tier.id]}</Text>
            <Text style={styles.rating}>{ranked.rating}</Text>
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
          </Panel>

          {newSeason ? (
            <Panel color={palette.sunLight} style={styles.note}>
              <Text style={styles.noteText}>{strings.ranked.newSeason}</Text>
            </Panel>
          ) : null}

          {unlocked ? (
            <>
              {opponent ? (
                <Panel style={styles.opponentCard}>
                  <View style={styles.opponentAvatar}>
                    <PieceImage piece={opponent.avatar} size={52} />
                  </View>
                  <View style={styles.opponentBody}>
                    <Text style={styles.muted}>{strings.ranked.nextOpponent}</Text>
                    <Text style={styles.opponentName} numberOfLines={1}>
                      {strings.ranked.opponentName(tierName(opponent.rating))}
                    </Text>
                    <Text style={styles.opponentRating}>{opponent.rating}</Text>
                  </View>
                </Panel>
              ) : null}
              <Text style={styles.shuffleNote}>{usesShuffle(ranked.rating) ? strings.ranked.shuffleOn : strings.ranked.shuffleLater}</Text>
              <GameButton label={strings.ranked.start} onPress={() => startMatch()} />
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
    strings.ranked.opponentName(tierName(match.opponent.rating))
  );
  const crossedShuffle = result && result.before < SHUFFLE_FROM && result.after >= SHUFFLE_FROM;
  const tierChanged = result && tierFor(result.after).id !== tierFor(result.before).id;
  // 무승부로 끝난 판은 결과 창에서도 이유를 알려 줌
  const drawReason = result?.outcome === 'draw' && game.isGameOver ? game.result?.drawReason : undefined;

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <View style={styles.column}>
        <TeamPanel
          side="b"
          avatar={match.opponent.avatar}
          name={strings.ranked.opponentName(tierName(match.opponent.rating))}
          detail={`${match.opponent.rating}`}
          power={powerOf(game.board, 'b')}
          maxPower={MAX_POWER}
          active={game.turn === 'b' && !game.isGameOver}
        />
      </View>

      <ChessBoard
        board={game.board}
        sideToMove={game.turn}
        interactive={game.canPlayerMove && !match.over}
        lastMove={game.lastMove}
        checkedKing={game.checkedKing}
        onMove={handleMove}
      />

      <View style={styles.column}>
        <TeamPanel
          side="w"
          avatar="wK"
          name={strings.battle.me}
          detail={`${ranked.rating}${match.shuffle ? ' · 🔀' : ''}`}
          power={powerOf(game.board, 'w')}
          maxPower={MAX_POWER}
          active={game.turn === 'w' && !game.isGameOver}
        />
        <DialogBox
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
        visible={resultReady && !evolving && !review.hideResult}
        art={<TierBadge tier={tierFor(result?.after ?? ranked.rating).id} size={92} />}
        celebrate={result?.outcome === 'win'}
        title={result?.outcome === 'win' ? strings.ranked.win : result?.outcome === 'loss' ? strings.ranked.loss : strings.ranked.draw}
        detail={result ? strings.ranked.change(result.before, result.after) : undefined}
        detailColor={result && result.after >= result.before ? palette.mintDark : palette.redDark}
        extra={
          tierChanged || crossedShuffle || drawReason ? (
            <View style={styles.extra}>
              {drawReason ? <Text style={styles.extraText}>{strings.endings[drawReason]}</Text> : null}
              {tierChanged ? (
                <Text style={styles.extraTitle}>
                  {result!.after > result!.before ? strings.ranked.tierUp(tierName(result!.after)) : strings.ranked.tierDown(tierName(result!.after))}
                </Text>
              ) : null}
              {crossedShuffle ? <Text style={styles.extraText}>{strings.ranked.shuffleUnlocked}</Text> : null}
            </View>
          ) : undefined
        }
        primary={{ label: strings.ranked.next, onPress: nextMatch }}
        secondary={{ label: strings.ranked.lobby, onPress: backToLobby }}
        link={review.canOpen ? { label: strings.review.open, onPress: review.open } : undefined}
      />

      <ReviewSheet
        visible={!!review.data}
        timeline={review.data?.timeline ?? []}
        finalBoard={review.data?.finalBoard ?? game.board}
        source="ranked"
        onClose={review.close}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
  lobby: { flexGrow: 1, justifyContent: 'center', alignSelf: 'center', width: '100%', maxWidth: 460, paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  tierCard: { alignItems: 'center', paddingHorizontal: 16, paddingTop: 18, paddingBottom: 14, gap: 6 },
  tierName: { fontSize: 28, marginTop: 4 },
  rating: { fontSize: 40, fontFamily: fonts.number, lineHeight: 46 },
  bar: { alignSelf: 'stretch', height: 16, borderRadius: 8, borderWidth: 2.5, borderColor: palette.ink, backgroundColor: palette.white, overflow: 'hidden' },
  barFill: { height: '100%' },
  muted: { fontSize: 14, color: palette.inkSoft },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 4 },
  note: { paddingHorizontal: 14, paddingVertical: 10 },
  noteText: { fontSize: 15, textAlign: 'center' },
  opponentCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 },
  opponentAvatar: { width: 64, height: 64, borderRadius: 16, borderWidth: 2.5, borderColor: palette.ink, backgroundColor: palette.redLight, alignItems: 'center', justifyContent: 'center' },
  opponentBody: { flex: 1, gap: 1 },
  opponentName: { fontSize: 20 },
  opponentRating: { fontSize: 18, fontFamily: fonts.number, color: palette.redDark },
  shuffleNote: { fontSize: 14, color: palette.inkSoft, textAlign: 'center' },
  rules: { fontSize: 13, color: palette.inkSoft, textAlign: 'center' },
  extra: { alignItems: 'center', gap: 4, marginTop: 10 },
  extraTitle: { fontSize: 19, textAlign: 'center' },
  extraText: { fontSize: 14, color: palette.inkSoft, textAlign: 'center' },
});
