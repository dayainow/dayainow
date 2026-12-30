import { Redirect, Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../../src/analytics';
import { DemoGate } from '../../src/demo/DemoGate';
import { DEMO_PUZZLES, DEMO_STAGES, FULL_GAME } from '../../src/demo/edition';
import { getStage } from '../../src/campaign/stages';
import { ChessBoard } from '../../src/components/ChessBoard';
import { ResultModal } from '../../src/components/ResultModal';
import { usePuzzle } from '../../src/game/usePuzzle';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { type PracticePuzzle, getPracticePuzzle, isPracticeUnlocked } from '../../src/puzzles/practice';
import { loadLatestProgress, recordPracticeSolve } from '../../src/storage/progress';
import { palette } from '../../src/theme';
import { Chip } from '../../src/ui/Chip';
import { DialogBox } from '../../src/ui/DialogBox';
import { GameButton } from '../../src/ui/GameButton';
import { MascotFace } from '../../src/ui/MascotFace';
import { Panel } from '../../src/ui/Panel';
import { Text } from '../../src/ui/Text';
import { useDelayedFlag } from '../../src/ui/useDelayedFlag';

export default function PracticeRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const puzzle = getPracticePuzzle(Number(id));
  if (!puzzle) return <Redirect href="/practice" />;
  // 다음 퍼즐로 넘어가면 상태가 새로 시작되도록 key로 다시 마운트
  const play = <PracticePlay key={puzzle.number} puzzle={puzzle} />;
  return puzzle.number <= DEMO_PUZZLES ? play : <DemoGate backTo="/practice">{play}</DemoGate>;
}

function PracticePlay({ puzzle }: { puzzle: PracticePuzzle }) {
  const strings = useStrings();
  const { fromStage, fromDaily } = useLocalSearchParams<{ fromStage?: string; fromDaily?: string }>();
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
  const [alreadySolved, setAlreadySolved] = useState<boolean | null>(null);
  const next = getPracticePuzzle(puzzle.number + 1);
  const nextIsAppOnly = !!next && next.number > DEMO_PUZZLES && !FULL_GAME;
  const back = {
    label: toDaily ? strings.screens.daily : strings.practice.list,
    onPress: () => router.dismissTo(toDaily ? '/daily' : '/practice'),
  };
  // 오늘의 퍼즐에서 시작한 연습은 다음 문제에서도 돌아갈 곳을 기억한다.
  const forward = returnToBattle ?? (next && fromDaily !== 'warmup' && !(dailyChain && nextIsAppOnly) ? {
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
      recordPracticeSolve(puzzle.number, attempts, hints).then(() => setShowResult(true));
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
      setAlreadySolved(!!saved.practice[puzzle.number]);
    });
    return () => { active = false; };
  }, [puzzle.number]);

  if (alreadySolved === null) return null;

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
      />

      <View style={styles.column}>
        <DialogBox
          text={
            play.message ??
            (alreadySolved ? strings.practice.alreadySolved : puzzle.mateIn === 1 ? strings.practice.instructionOne : strings.daily.instruction)
          }
        />
        {play.solved ? (
          <View style={styles.row}>
            {forward && <GameButton {...forward} style={styles.flex} />}
            <GameButton {...back} variant={forward ? 'white' : 'sun'} style={styles.flex} />
          </View>
        ) : (
          <GameButton label={strings.daily.hint} onPress={play.showHint} variant="white" disabled={!play.canHint} />
        )}
      </View>

      <ResultModal
        visible={resultVisible}
        art={<MascotFace mood="happy" size={100} />}
        celebrate
        title={strings.practice.solved}
        detail={`${strings.daily.attempts(play.attempts)}${play.hints > 0 ? ` · 💡${play.hints}` : ''}`}
        detailColor={palette.ink}
        primary={forward ?? back}
        secondary={{ label: strings.daily.close, onPress: () => setShowResult(false) }}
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
  row: { flexDirection: 'row', gap: 10 },
  // 반쪽 버튼: 안쪽 여백을 줄여 긴 글자도 두 줄 안에
  flex: { flex: 1, paddingHorizontal: 8 },
});
