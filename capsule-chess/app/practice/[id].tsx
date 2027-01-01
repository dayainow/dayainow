import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../../src/analytics';
import { DemoGate } from '../../src/demo/DemoGate';
import { AVAILABLE_PUZZLES, DEMO_PUZZLES, DEMO_STAGES, FULL_GAME } from '../../src/demo/edition';
import { getStage } from '../../src/campaign/stages';
import { ChessBoard } from '../../src/components/ChessBoard';
import { ResultModal } from '../../src/components/ResultModal';
import { usePuzzle } from '../../src/game/usePuzzle';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { type PracticePuzzle, getPracticePuzzle, hasPracticeStar, isPracticeUnlocked, practiceStarProgress } from '../../src/puzzles/practice';
import { type PracticeRecord, loadLatestProgress, recordPracticeSolve } from '../../src/storage/progress';
import { palette } from '../../src/theme';
import { Chip } from '../../src/ui/Chip';
import { DialogBox } from '../../src/ui/DialogBox';
import { GameButton } from '../../src/ui/GameButton';
import { MascotFace } from '../../src/ui/MascotFace';
import { Panel } from '../../src/ui/Panel';
import { PracticeBadge } from '../../src/ui/PracticeBadge';
import { Text } from '../../src/ui/Text';
import { useDelayedFlag } from '../../src/ui/useDelayedFlag';

export default function PracticeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [round, setRound] = useState(0);
  const puzzle = getPracticePuzzle(Number(id));
  if (!puzzle) return <Redirect href="/practice" />;
  // 주소와 복귀 경로는 그대로 둔 채 같은 문제의 판과 힌트만 새로 시작한다.
  const play = <PracticePlay key={`${puzzle.number}-${round}`} puzzle={puzzle} retry={() => setRound(n => n + 1)} />;
  return puzzle.number <= DEMO_PUZZLES ? play : <DemoGate backTo="/practice">{play}</DemoGate>;
}

function PracticePlay({ puzzle, retry }: { puzzle: PracticePuzzle; retry: () => void }) {
  const strings = useStrings();
  const { fromStage, fromDaily, starRun } = useLocalSearchParams<{ fromStage?: string; fromDaily?: string; starRun?: string }>();
  const stage = puzzle.mateIn === 1 ? getStage(Number(fromStage)) : undefined;
  const dailyChain = fromDaily === '1';
  const toDaily = dailyChain || fromDaily === 'warmup';
  const firstMove = useRef(true);
  const returnToBattle = stage && (FULL_GAME || stage.id <= DEMO_STAGES) ? {
    label: strings.campaign.backToBattle,
    onPress: () => {
      track('practice_return', { stage: stage.id });
      router.replace(`/campaign/${stage.id}`);
    },
  } : null;
  const [showResult, setShowResult] = useState(false);
  const [previous, setPrevious] = useState<PracticeRecord | null | undefined>(undefined);
  const [starResult, setStarResult] = useState<ReturnType<typeof practiceStarProgress>>();
  const hadStar = hasPracticeStar(previous ?? undefined);
  const collecting = starRun === '1' && !fromStage && !fromDaily && !!previous && !hadStar;
  const next = getPracticePuzzle(puzzle.number + 1);
  const nextIsAppOnly = !!next && next.number > DEMO_PUZZLES && !FULL_GAME;
  const back = {
    label: toDaily ? strings.screens.daily : strings.practice.list,
    onPress: () => router.dismissTo(toDaily ? '/daily' : '/practice'),
  };
  // 오늘의 퍼즐에서 시작한 연습은 다음 문제에서도 돌아갈 곳을 기억한다.
  const regularForward = returnToBattle ?? (next && fromDaily !== 'warmup' && !(dailyChain && nextIsAppOnly) ? {
    label: nextIsAppOnly ? strings.demo.morePuzzles : `${strings.practice.next} ▶`,
    onPress: () => {
      if (nextIsAppOnly) router.push(`/practice/${next.number}`);
      else if (dailyChain) router.replace({ pathname: '/practice/[id]', params: { id: next.number, fromDaily: '1' } });
      else router.replace(`/practice/${next.number}`);
    },
  } : null);
  // 체크메이트 도장을 보고 나서 결과 창
  const resultVisible = useDelayedFlag(showResult, 1000);

  const play = usePuzzle({
    board: puzzle.board,
    mateIn: puzzle.mateIn,
    onSolved: (attempts, hints) => {
      track('practice_solved', { number: puzzle.number, attempts, hints, dailyChain });
      recordPracticeSolve(puzzle.number, attempts, hints).then(saved => {
        // 마지막 별은 일반 풀이, 데일리에서 이어 풀기, 별 재도전 어디서나 얻을 수 있다.
        setStarResult(practiceStarProgress(saved.practice, AVAILABLE_PUZZLES));
        setShowResult(true);
      });
    },
  });

  useEffect(() => {
    let active = true;
    loadLatestProgress().then(saved => {
      if (!active) return;
      if (!isPracticeUnlocked(saved.practice, puzzle.number)) {
        router.replace('/practice');
        return;
      }
      track('practice_open', { number: puzzle.number });
      setPrevious(saved.practice[puzzle.number] ?? null);
    });
    return () => { active = false; };
  }, [puzzle.number]);

  if (previous === undefined) return null;
  const earnedStar = play.solved && !hadStar && hasPracticeStar(play);
  const earnedBadge = earnedStar && starResult?.stars === AVAILABLE_PUZZLES;
  const starMessage = starResult?.stars === AVAILABLE_PUZZLES - 1 ? strings.practice.oneStarLeft : strings.practice.starEarned;
  const offerRetry = play.solved && !hadStar && !earnedStar;
  const retryAction = { label: `★ ${strings.practice.starRetry}`, onPress: retry };
  const target = starResult?.nextStar;
  const nextStar = target ? {
    label: `★ ${strings.practice.nextStar} · #${target}`,
    onPress: () => router.replace({ pathname: '/practice/[id]', params: { id: target, starRun: '1' } }),
  } : null;
  const forward = collecting ? (offerRetry ? retryAction : nextStar) : regularForward;
  // 결과 창을 닫으면 목록 버튼과 한 줄을 나눠 쓴다. 긴 번역에서도 문제 번호를 남긴다.
  const compactLabel = offerRetry ? `★ ${strings.practice.retry}` : `★ #${target} ▶`;
  const close = { label: strings.daily.close, onPress: () => setShowResult(false) };
  const secondary = earnedBadge && !toDaily && !stage
    ? { label: `${strings.practice.trio} ▶`, onPress: () => router.replace('/practice/trio') }
    : collecting && forward ? back : offerRetry
    ? <GameButton {...retryAction} variant="mint" size="sm" /> : undefined;
  const instruction = puzzle.mateIn === 1 ? strings.practice.instructionOne : strings.daily.instruction;
  const retryGoal = previous && !hadStar && !play.solved && play.attempts === 1 && play.hints === 0;

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <Stack.Screen options={{ title: strings.practice.puzzleTitle(puzzle.number) }} />
      <View style={styles.column}>
        <Panel color={palette.mintLight} style={styles.header}>
          <View style={styles.headerBody}>
            <Text style={styles.kicker}>{strings.practice.puzzleTitle(puzzle.number)}</Text>
            <Text style={styles.title}>{strings.daily.mateIn(puzzle.mateIn)}</Text>
          </View>
          {!play.solved && <Chip label={strings.daily.movesLeft(play.movesLeft)} />}
        </Panel>
      </View>

      <ChessBoard
        board={play.board}
        sideToMove="w"
        interactive={!play.solved && play.turn === 'w'}
        lastMove={play.lastMove}
        checkedKing={play.checkedKing}
        onMove={move => {
          if (firstMove.current && dailyChain) track('daily_practice_move', { number: puzzle.number });
          firstMove.current = false;
          play.handleMove(move);
        }}
        hint={play.hintSquare}
        comparison={play.comparison}
      />

      <View style={styles.column}>
        <DialogBox text={play.message ?? (retryGoal ? `★ ${strings.practice.starGoal}` : previous ? strings.practice.alreadySolved : instruction)} />
        {play.solved ? (
          <View style={styles.row}>
            {forward && <GameButton
              label={collecting ? compactLabel : forward.label}
              accessibilityLabel={forward.label}
              onPress={forward.onPress}
              style={styles.flex}
            />}
            <GameButton {...back} variant={forward ? 'white' : 'sun'} style={styles.flex} />
          </View>
        ) : (
          <GameButton label={strings.daily.hint} onPress={play.showHint} variant="white" disabled={!play.canHint} />
        )}
      </View>

      <ResultModal
        visible={resultVisible}
        art={earnedBadge ? <PracticeBadge size={128} /> : <MascotFace mood="happy" size={100} />}
        celebrate
        title={earnedBadge ? strings.practice.allStars : strings.practice.solved}
        detail={earnedStar && starResult && (collecting || earnedBadge) ? `★ ${starResult.stars}/${AVAILABLE_PUZZLES}` :
          `${strings.daily.attempts(play.attempts)}${play.hints > 0 ? ` · 💡${play.hints}` : ''}`}
        detailColor={palette.ink}
        extra={earnedStar && !earnedBadge && <Chip label={`★ ${starMessage}`} color={palette.sun} style={styles.star} />}
        primary={forward ?? back}
        secondary={secondary ?? close}
        link={secondary ? close : undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  headerBody: { flex: 1 },
  kicker: { fontSize: 14, color: palette.mintDark },
  title: { fontSize: 22 },
  star: { marginTop: 8 },
  row: { flexDirection: 'row', gap: 10 },
  // 반쪽 버튼: 안쪽 여백을 줄여 긴 글자도 두 줄 안에
  flex: { flex: 1, paddingHorizontal: 8 },
});
