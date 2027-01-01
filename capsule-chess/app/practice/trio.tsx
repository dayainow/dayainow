import { Redirect, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChessBoard } from '../../src/components/ChessBoard';
import { ResultModal } from '../../src/components/ResultModal';
import { AVAILABLE_PUZZLES } from '../../src/demo/edition';
import { usePuzzle } from '../../src/game/usePuzzle';
import { useStrings } from '../../src/i18n/LanguageProvider';
import {
  type PracticePuzzle, drawPracticeTrio, hasPracticeStar, practiceStarProgress, scoreTrioPuzzle, startTrioRound,
} from '../../src/puzzles/practice';
import { loadLatestProgress } from '../../src/storage/progress';
import { palette } from '../../src/theme';
import { Chip } from '../../src/ui/Chip';
import { DialogBox } from '../../src/ui/DialogBox';
import { GameButton } from '../../src/ui/GameButton';
import { Panel } from '../../src/ui/Panel';
import { Text } from '../../src/ui/Text';
import { useDelayedFlag } from '../../src/ui/useDelayedFlag';

// 별을 모두 모은 뒤의 짧은 연습. 도장 기록과 분리하고 화면을 나가면 끝낸다.
export default function TrioRoute() {
  const [puzzles, setPuzzles] = useState<PracticePuzzle[] | null>();
  const [round, setRound] = useState(() => startTrioRound());
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    loadLatestProgress().then(({ practice }) => {
      if (!active) return;
      const { stars } = practiceStarProgress(practice, AVAILABLE_PUZZLES);
      setPuzzles(stars === AVAILABLE_PUZZLES ? drawPracticeTrio(AVAILABLE_PUZZLES) : null);
    });
    return () => { active = false; };
  }, []);

  if (puzzles === undefined) return null;
  if (!puzzles) return <Redirect href="/practice" />;
  const restart = (keep?: boolean[]) => {
    // 마지막 한 문제를 연달아 다시 풀어도 직전 힌트와 결과 창이 남지 않게 한다.
    setAttempt(n => n + 1);
    setRound(startTrioRound(keep));
  };
  return (
    <TrioPlay
      key={`${attempt}-${round.step}`}
      puzzle={puzzles[round.order[round.step]]}
      round={round}
      next={scores => setRound({ ...round, step: round.step + 1, scores })}
      restart={restart}
      shuffle={() => {
        setPuzzles(drawPracticeTrio(AVAILABLE_PUZZLES, puzzles));
        restart();
      }}
    />
  );
}

type Props = {
  puzzle: PracticePuzzle;
  round: ReturnType<typeof startTrioRound>;
  next: (scores: boolean[]) => void;
  restart: (keep?: boolean[]) => void;
  shuffle: () => void;
};

function TrioPlay({ puzzle, round, next, restart, shuffle }: Props) {
  const { practice: s, daily } = useStrings();
  const play = usePuzzle(puzzle);
  const clean = hasPracticeStar(play);
  const finished = play.solved && round.step + 1 === round.order.length;
  const visible = useDelayedFlag(finished, 900);
  const results = play.solved ? scoreTrioPuzzle(round, clean) : round.scores;
  const total = results.filter(Boolean).length;
  const complete = total === 3;
  const perfect = complete && round.order.length === 3;
  const same = { label: s.retryTrio, onPress: () => restart() };
  const fresh = { label: s.newTrio, onPress: shuffle };
  const missed = total > 0 && !complete
    ? { label: s.retryMissed(3 - total), onPress: () => restart(results) } : null;
  const list = { label: s.list, onPress: () => router.dismissTo('/practice') };
  const message = play.solved ? (clean ? `★ ${s.starEarned}` : s.solved) :
    play.message ?? (clean ? `★ ${s.starGoal}` : s.noStar);

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <View style={styles.column}>
        <Panel color={palette.mintLight} style={styles.header}>
          <View style={styles.row}>
            <Text style={styles.step}>{round.step + 1}/{round.order.length} · #{puzzle.number}</Text>
            {!play.solved && <Chip label={daily.movesLeft(play.movesLeft)} />}
          </View>
          <View style={styles.row}>
            <Text style={styles.title}>{daily.mateIn(puzzle.mateIn)}</Text>
            <Text style={styles.score}>★ {total}/3</Text>
          </View>
        </Panel>
      </View>
      <ChessBoard board={play.board} sideToMove="w" interactive={!play.solved && play.turn === 'w'}
        lastMove={play.lastMove} checkedKing={play.checkedKing} onMove={play.handleMove}
        hint={play.hintSquare} comparison={play.comparison} />
      <View style={styles.column}>
        <DialogBox text={message} />
        {!play.solved
          ? <GameButton label={daily.hint} variant="white" onPress={play.showHint} disabled={!play.canHint} />
          : finished ? <GameButton {...list} variant="white" />
          : <GameButton label={`${s.next} ▶`} onPress={() => next(results)} />}
      </View>
      <ResultModal
        visible={visible}
        art={<View style={styles.stars}>{results.map((won, i) => (
          <View key={i} style={[styles.coin, won && styles.won]}>
            <Text style={[styles.symbol, won && styles.gold]} allowFontScaling={false}>{won ? '★' : '☆'}</Text>
          </View>
        ))}</View>}
        celebrate={complete}
        title={perfect ? s.perfectTrio : complete ? s.allStars : s.trio}
        detail={complete && !perfect ? '★ 3/3' : `★ ${total}/3 · ${s.starGoal}`}
        primary={missed ?? (complete ? fresh : same)}
        secondary={complete ? same : fresh}
        link={missed ? [same, list] : list}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', paddingTop: 6, paddingBottom: 16, justifyContent: 'center' },
  column: { width: '100%', maxWidth: 480, gap: 10, paddingHorizontal: 14 },
  header: { paddingHorizontal: 14, paddingVertical: 8, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, minHeight: 26 },
  step: { fontSize: 15, color: palette.mintDark },
  title: { fontSize: 22, flexShrink: 1 },
  score: { fontSize: 18, color: palette.mintDark },
  stars: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  coin: { width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderBottomWidth: 5, borderColor: palette.line,
    backgroundColor: palette.panelInner, alignItems: 'center', justifyContent: 'center' },
  won: { backgroundColor: palette.ink, borderColor: palette.ink },
  symbol: { fontSize: 30, color: palette.inkSoft },
  gold: { color: palette.sun },
});
