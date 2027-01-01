import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../src/analytics';
import { nextStageId } from '../src/campaign/stages';
import { ChessBoard } from '../src/components/ChessBoard';
import { MiniBoard } from '../src/components/MiniBoard';
import { ResultModal } from '../src/components/ResultModal';
import { StreakTrack } from '../src/components/StreakTrack';
import { MODAL_SWAP_MS, ShareCardModal } from '../src/components/ShareCard';
import { AVAILABLE_PUZZLES } from '../src/demo/edition';
import { resumePuzzle } from '../src/game/puzzleCheckpoint';
import { usePuzzle } from '../src/game/usePuzzle';
import { useStrings } from '../src/i18n/LanguageProvider';
import { enableDailyReminder, isReminderSupported } from '../src/notifications';
import { type DailyPuzzle, dailyPuzzleForKey } from '../src/puzzles/daily';
import { type PracticePuzzle, getPracticePuzzle, nextPracticeNumber, warmupNumber } from '../src/puzzles/practice';
import { type Progress, currentStreak, loadLatestProgress, recordDailySolve, saveDailyCheckpoint } from '../src/storage/progress';
import { DEFAULT_SETTINGS, type Settings, loadSettings, updateSettings } from '../src/storage/settings';
import { isReviewStreak, requestReviewLater } from '../src/review';
import { palette } from '../src/theme';
import { Chip } from '../src/ui/Chip';
import { DialogBox } from '../src/ui/DialogBox';
import { GameButton } from '../src/ui/GameButton';
import { MascotFace } from '../src/ui/MascotFace';
import { Panel } from '../src/ui/Panel';
import { Text } from '../src/ui/Text';
import { streakReward } from '../src/ui/boardThemes';
import { useDelayedFlag } from '../src/ui/useDelayedFlag';
import { useLocalDay, useMidnightCountdown } from '../src/utils/useLocalDay';

export default function DailyScreen() {
  const today = useLocalDay();
  const puzzle = useMemo(() => dailyPuzzleForKey(today), [today]);
  const [loaded, setLoaded] = useState<{ dateKey: string; progress: Progress } | null>(null);

  // 도장에서 돌아오면 다음 문제만 갱신한다. 오늘 두던 판은 날짜가 바뀔 때만 새로 만든다.
  useFocusEffect(useCallback(() => {
    let active = true;
    loadLatestProgress().then(progress => {
      if (active) setLoaded({ dateKey: today, progress });
    });
    return () => { active = false; };
  }, [today]));

  if (loaded?.dateKey !== today) return null;
  return <DailyPlay key={today} puzzle={puzzle} initial={loaded.progress} />;
}

function OneMorePuzzle({ puzzle, onPress }: { puzzle: PracticePuzzle; onPress: () => void }) {
  const s = useStrings();
  const title = s.practice.puzzleTitle(puzzle.number);
  const goal = s.daily.mateIn(puzzle.mateIn);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={s.practice.oneMore}
      accessibilityHint={title + ' · ' + goal} onPress={onPress}
      style={({ pressed }) => [styles.oneMore, pressed && styles.pressed]}>
      <View style={styles.previewBoard} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <MiniBoard board={puzzle.board} size={64} />
      </View>
      <View style={styles.headerBody}>
        <Text style={styles.action}>{s.practice.oneMore}</Text>
        <Text style={styles.previewText}>{title}</Text>
        <Text style={styles.previewText}>{goal}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

function DailyPlay({ puzzle, initial }: { puzzle: DailyPuzzle; initial: Progress }) {
  const strings = useStrings();
  const compact = useWindowDimensions().height < 680;
  const record = initial.daily.records[puzzle.dateKey];
  const completed = record?.solved ? record : undefined;
  const [resume] = useState(() => completed ? null : resumePuzzle(puzzle, initial.daily.pending));
  const [showResult, setShowResult] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [progress, setProgress] = useState(initial);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const mounted = useRef(true);
  const shareTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const play = usePuzzle({
    board: puzzle.board,
    mateIn: puzzle.mateIn,
    completed,
    resume,
    onCheckpoint: checkpoint => saveDailyCheckpoint({ ...checkpoint, dateKey: puzzle.dateKey }),
    onHint: () => track('daily_hint', { number: puzzle.number }),
    onWrong: attempt => track('daily_wrong', { number: puzzle.number, attempt }),
    onSolved: (attempts, hints) => {
      track('daily_solved', { number: puzzle.number, attempts, hints });
      recordDailySolve(puzzle.dateKey, attempts, hints).then(saved => {
        if (!mounted.current) return;
        setProgress(saved);
        setShowResult(true);
        if (isReviewStreak(currentStreak(saved, puzzle.dateKey))) reviewTimer.current = requestReviewLater('streak');
      });
    },
  });
  const { solved, attempts, hints, setMessage } = play;
  const countdown = useMidnightCountdown(solved);
  // 체크메이트 도장을 보고 나서 결과 창
  const resultVisible = useDelayedFlag(showResult, 1000);
  const nextPuzzle = useMemo(() => {
    if (!solved) return;
    const n = nextPracticeNumber(initial.practice, AVAILABLE_PUZZLES);
    return n ? getPracticePuzzle(n) : undefined;
  }, [initial.practice, solved]);
  const openPractice = (id: number, fromDaily: '1' | 'warmup') => {
    clearTimeout(reviewTimer.current);
    setShowResult(false);
    router.push({ pathname: '/practice/[id]', params: { id, fromDaily } });
  };
  const oneMore = nextPuzzle && <OneMorePuzzle puzzle={nextPuzzle} onPress={() => openPractice(nextPuzzle.number, '1')} />;

  useEffect(() => {
    mounted.current = true;
    track('daily_open', { number: puzzle.number, solved: !!completed });
    loadSettings().then(setSettings);
    return () => {
      mounted.current = false;
      clearTimeout(shareTimer.current);
      clearTimeout(reviewTimer.current);
    };
  }, []);

  const streak = currentStreak(progress, puzzle.dateKey);
  const { earned } = streakReward(progress.achievements, initial.achievements);
  const equipReward = async () => {
    if (!earned) return;
    const id = earned.theme.id;
    setSettings(await updateSettings({ boardTheme: id }));
    track('theme_select', { id });
  };

  // 결과 카드 미리보기를 열어 이미지나 텍스트로 공유
  // 결과 창이 닫히는 애니메이션이 끝난 뒤 공유 창을 띄움 (iOS는 두 창을 동시에 띄우지 못함)
  const share = () => {
    setShowResult(false);
    shareTimer.current = setTimeout(() => setShowShare(true), MODAL_SWAP_MS);
  };
  const shareContent = { kind: 'daily' as const, number: puzzle.number, mateIn: puzzle.mateIn, attempts, hints, streak: Math.max(streak, 1) };

  const turnOnReminder = async () => {
    const enabled = await enableDailyReminder(strings.notification);
    track('reminder_prompt', { action: enabled ? 'enabled' : 'denied' });
    setSettings(await updateSettings(enabled ? { reminderEnabled: true } : { reminderPromptDismissed: true }));
    setMessage(enabled ? strings.daily.reminderEnabled : strings.daily.reminderDenied);
  };

  const dismissReminder = async () => {
    track('reminder_prompt', { action: 'dismissed' });
    setSettings(await updateSettings({ reminderPromptDismissed: true }));
  };

  const continueCampaign = () => {
    const next = nextStageId(progress.campaign);
    router.push(next ? `/campaign/${next}` : '/campaign');
  };

  // 마지막 수와 도장이 보일 때는 같은 판 크기를 유지한다. 결과 창을 닫은 뒤에만 아래 동작을 바꾼다.
  const finished = solved && !!progress.daily.records[puzzle.dateKey]?.solved && !showResult;
  const askReminder = finished && isReminderSupported && !settings.reminderEnabled && !settings.reminderPromptDismissed;

  useEffect(() => {
    if (askReminder) track('reminder_prompt', { action: 'shown' });
  }, [askReminder]);

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <View style={styles.column}>
        <Panel color={palette.sun} style={styles.header}>
          <View style={styles.headerBody}>
            <Text style={styles.kicker}>{strings.daily.title(puzzle.number)}</Text>
            <Text style={styles.title}>{strings.daily.mateIn(puzzle.mateIn)}</Text>
          </View>
          {!solved && <Chip label={strings.daily.movesLeft(play.movesLeft)} />}
          {solved && <Chip label={`🔥 ${Math.max(streak, 1)}`} />}
        </Panel>
      </View>

      <ChessBoard
        board={play.board}
        sideToMove="w"
        interactive={!solved && play.turn === 'w'}
        lastMove={play.lastMove}
        checkedKing={play.checkedKing}
        onMove={play.handleMove}
        hint={play.hintSquare}
        comparison={play.comparison}
      />

      <ScrollView style={styles.controls} contentContainerStyle={[styles.column, compact && styles.tight]} bounces={false}>
        {finished ? (
          <>
            <Text style={styles.done}>{play.message ?? strings.daily.alreadySolved}</Text>
            <Text style={styles.countdown}>{strings.daily.nextPuzzleIn(countdown)}</Text>
            {oneMore}
            <View style={styles.row}>
              <GameButton label={strings.daily.share} onPress={share} variant={oneMore ? 'white' : 'sun'} size="sm" style={styles.flex} />
              <GameButton label={strings.daily.continueCampaign} onPress={continueCampaign} variant="white" size="sm" style={styles.flex} />
            </View>
            {!oneMore && <Pressable accessibilityRole="button" onPress={() => router.push('/practice')} hitSlop={8}>
              <Text style={styles.more}>{strings.practice.morePuzzles} ›</Text>
            </Pressable>}
            {askReminder && (
              <Panel style={styles.reminder}>
                <Text style={styles.reminderTitle}>{strings.daily.reminderTitle}</Text>
                <Text style={styles.reminderBody}>{strings.daily.reminderBody}</Text>
                <View style={styles.row}>
                  <GameButton label={strings.daily.reminderOn} onPress={turnOnReminder} variant="mint" size="sm" />
                  <GameButton label={strings.daily.reminderLater} onPress={dismissReminder} variant="white" size="sm" />
                </View>
              </Panel>
            )}
          </>
        ) : (
          <>
            <DialogBox text={solved ? strings.daily.alreadySolved : play.message ?? strings.daily.instruction} compact={compact} />
            <GameButton label={strings.daily.hint} onPress={play.showHint} variant="white" disabled={!play.canHint} />
            <Pressable
              accessibilityRole="button"
              disabled={solved}
              style={styles.practiceLink}
              onPress={() => openPractice(warmupNumber(initial.practice, AVAILABLE_PUZZLES, puzzle.number), 'warmup')}
            >
              <Text style={styles.more}>{strings.daily.tryOneMove} ›</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      <ShareCardModal
        visible={showShare}
        onClose={() => setShowShare(false)}
        content={shareContent}
        onCopied={() => {
          setShowShare(false);
          setMessage(strings.daily.copied);
        }}
      />

      <ResultModal
        visible={showResult && resultVisible}
        art={<MascotFace mood="happy" size={compact ? 68 : 100} />}
        celebrate
        title={strings.daily.solved}
        detail={`${strings.daily.attempts(attempts)}${hints > 0 ? ` · 💡${hints}` : ''} · ${strings.daily.streak(Math.max(streak, 1))}`}
        detailColor={palette.ink}
        extra={
          <View style={styles.rewards}>
            <StreakTrack streak={streak} achievements={progress.achievements} before={initial.achievements} celebrate={resultVisible} />
            {earned && (
              <GameButton
                label={settings.boardTheme === earned.theme.id ? strings.themes.inUse : strings.themes.use}
                disabled={settings.boardTheme === earned.theme.id}
                variant="mint" size="sm" onPress={equipReward}
              />
            )}
          </View>
        }
        primary={oneMore ?? { label: strings.daily.share, onPress: share }}
        secondary={oneMore ? { label: strings.daily.share, onPress: share }
          : { label: strings.daily.close, onPress: () => setShowResult(false) }}
        link={oneMore ? { label: strings.daily.close, onPress: () => setShowResult(false) } : undefined}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingTop: 6, paddingBottom: 16 },
  column: { alignSelf: 'stretch', width: '100%', maxWidth: 480, marginHorizontal: 'auto', paddingHorizontal: 14, gap: 10 },
  controls: { flexGrow: 0, alignSelf: 'stretch', maxHeight: '60%' },
  tight: { gap: 6 },
  done: { textAlign: 'center', fontSize: 17 },
  oneMore: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: palette.sun, borderRadius: 18,
    paddingVertical: 7, paddingHorizontal: 10, borderWidth: 3, borderBottomWidth: 6, borderColor: palette.ink },
  pressed: { marginTop: 3, borderBottomWidth: 3 },
  action: { fontSize: 18, marginBottom: 2 },
  previewBoard: { pointerEvents: 'none' },
  previewText: { fontSize: 13, color: '#584215' },
  arrow: { fontSize: 24 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 8 },
  headerBody: { flex: 1 },
  kicker: { fontSize: 14, color: '#7A5B00' },
  title: { fontSize: 22 },
  countdown: { fontSize: 15, color: palette.inkSoft, textAlign: 'center' },
  rewards: { alignSelf: 'stretch', gap: 8 },
  more: { fontSize: 15, color: palette.blueDark, textAlign: 'center' },
  practiceLink: { alignSelf: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 12 },
  row: { flexDirection: 'row', gap: 10, justifyContent: 'center' },
  // 반쪽 버튼: 안쪽 여백을 줄여 긴 글자도 두 줄 안에
  flex: { flex: 1, paddingHorizontal: 8 },
  reminder: { alignItems: 'center', gap: 6, padding: 12 },
  reminderTitle: { fontSize: 16 },
  reminderBody: { fontSize: 13, color: palette.inkSoft, textAlign: 'center', marginBottom: 4 },
});
