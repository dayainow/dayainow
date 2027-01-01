import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { opponentFor } from '../campaign/league';
import { getStage } from '../campaign/stages';
import { findKing, isInCheck, type Move } from '../engine/chessEngine';
import { feedback } from '../feedback/feedback';
import { finishKey, finishPuzzle, squareName, tryFinish, type TimelineStep } from '../game/review';
import { useStrings } from '../i18n/LanguageProvider';
import { encodeBoard } from '../puzzles/codec';
import { type Highlight, addHighlightAnswer } from '../puzzles/highlights';
import { recordHighlightAnswer } from '../storage/progress';
import { palette } from '../theme';
import { GameButton } from '../ui/GameButton';
import { Panel } from '../ui/Panel';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';
import { useModalPresence } from '../ui/modalPresence';
import { ChessBoard } from './ChessBoard';

type Scene = Pick<TimelineStep, 'before' | 'move'> & { after: TimelineStep['before'] };
type Props = Scene & {
  practice?: Scene & { moveNumber: number };
  reduced: boolean; mode: 'replay' | 'puzzle'; onClose: () => void; onNext?: () => void;
  highlight?: Highlight; onProgress: (updated: Highlight) => void; onRematch?: () => void;
};

export function WinningMove({ before, move, after, practice, reduced, mode, onClose, onNext, highlight, onProgress, onRematch }: Props) {
  useModalPresence(true);
  const s = useStrings();
  const { width, height } = useWindowDimensions();
  const boardHeight = Math.max(180, Math.min(350, width - 38, height - 244));
  const [puzzling, setPuzzling] = useState(mode === 'puzzle');
  // 퍼즐의 실전 보기는 항상 원래 마지막 수부터 보여 준다.
  const [watchPractice, setWatchPractice] = useState(mode === 'replay' && !!practice);
  const scene = watchPractice && practice ? practice : { before, move, after };
  const position = encodeBoard(before);
  const saved = highlight?.position === position ? highlight : undefined;
  const remember = (answer: Move) => {
    if (!saved) return;
    const key = finishKey(answer);
    const updated = addHighlightAnswer(saved, key);
    if (updated === saved) return;
    onProgress(updated);
    void recordHighlightAnswer(position, key);
  };
  return (
    <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose}>
      <ScrollView style={styles.overlay} contentContainerStyle={styles.content}>
        <Panel style={styles.card}>
          {puzzling ? (
            <Puzzle key={position} before={before} reduced={reduced} height={boardHeight} found={saved?.found} onSolve={remember}
              onWatch={() => setPuzzling(false)} onNext={onNext} onClose={onClose}
              rematch={saved && onRematch ? <Rematch item={saved} onPress={onRematch} /> : null} />
          ) : (
            <>
              {practice ? (
                <View style={styles.tabs}>
                  {[s.review.practiceTurn(practice.moveNumber), s.review.winningMove].map((label, i) => {
                    const selected = watchPractice === (i === 0);
                    return (
                      <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                        accessibilityState={{ selected }} onPress={() => setWatchPractice(i === 0)}
                        style={({ pressed }) => [styles.tab, selected && styles.selected, pressed && styles.pressed]}>
                        <Text style={styles.tabText}>{label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : <Text style={styles.title}>{s.review.winningMove}</Text>}
              <Replay key={watchPractice ? 'practice' : 'finish'} {...scene} reduced={reduced} height={boardHeight} />
              <GameButton label={s.review.close} size="sm" style={styles.close} onPress={onClose} />
            </>
          )}
        </Panel>
      </ScrollView>
    </Modal>
  );
}

export const rematchAction = (item: Highlight, s: ReturnType<typeof useStrings>) =>
  !item.shuffle ? s.stickers.next : item.openingOrder ? s.review.sameMatch : s.review.freshMatch;

function Rematch({ item, onPress }: { item: Highlight; onPress: () => void }) {
  const s = useStrings();
  const rival = opponentFor(getStage(item.stageId)!);
  const name = s.league.opponents[rival.index];
  const action = rematchAction(item, s);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={name + ' · ' + action} onPress={onPress}
      style={({ pressed }) => [styles.rematch, pressed && styles.pressed]}>
      <PieceImage piece={rival.avatar} size={30} />
      <View style={styles.caption}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.action}>{action}</Text>
      </View>
    </Pressable>
  );
}

function MoveLine({ before, move, after }: Scene) {
  const { fromR, fromC, toR, toC } = move;
  const mover = before[fromR][fromC];
  const landed = after[toR][toC];
  return (
    <View style={styles.line}>
      {mover && <PieceImage piece={mover} size={32} />}
      <Text style={styles.coordinate}>{squareName(fromR, fromC)} → {squareName(toR, toC)}</Text>
      {landed && landed !== mover && <PieceImage piece={landed} size={32} />}
    </View>
  );
}

type BoardProps = Pick<Props, 'before' | 'reduced'> & { height: number };

function Puzzle({ before, reduced, height, onWatch, onNext, found, onSolve, onClose, rematch }: BoardProps & {
  onWatch: () => void; onNext?: () => void; found?: string[]; onSolve: (move: Move) => void;
  onClose: () => void; rematch: React.ReactNode;
}) {
  const s = useStrings();
  const [puzzle, setPuzzle] = useState(() => {
    const initial = finishPuzzle(before, found);
    // 다 푼 퍼즐을 열면 이번 연습만 처음부터 시작한다.
    return initial.remaining.length ? initial : { ...initial, remaining: initial.answers };
  });
  const [attempt, setAttempt] = useState<ReturnType<typeof tryFinish>>(null);
  const [hint, setHint] = useState(false);
  const solved = attempt?.grade === 'solved';
  const { answers, remaining } = puzzle;
  const count = answers.length > 1 ? ' · ' + (answers.length - remaining.length) + '/' + answers.length : '';
  const board = attempt?.board ?? before;
  const turn = attempt ? 'b' : 'w';
  const key = hint && remaining[0];
  const message = attempt?.grade === 'repeat' ? s.review.alreadyFound : attempt ? s.review.drillMiss :
    hint ? s.daily.hintShown : s.game.sideTurn(s.side.w);

  useEffect(() => {
    if (!attempt) return;
    const timer = solved ? setTimeout(feedback.win, 250) : setTimeout(() => setAttempt(null), 1100);
    return () => clearTimeout(timer);
  }, [attempt, solved]);

  const play = (move: Move) => {
    if (attempt) return;
    const result = tryFinish(puzzle, move);
    if (!result) return;
    setHint(false);
    setAttempt(result);
    setPuzzle(result.puzzle);
    if (result.grade === 'solved') onSolve(move);
  };

  return (
    <>
      <Text style={styles.title} accessibilityLiveRegion="polite">
        {(solved ? s.daily.solved : s.daily.mateIn(1)) + count}
      </Text>
      {solved ? <MoveLine before={before} move={attempt.move} after={board} /> : (
        <View style={[styles.line, styles.message, attempt && styles.miss]}>
          <Text style={styles.prompt} accessibilityLiveRegion="polite">{message}</Text>
        </View>
      )}
      <View style={{ height }}>
        <ChessBoard key={reduced ? turn : 'play'} board={board} sideToMove={turn} interactive={!attempt}
          lastMove={attempt?.move ?? null} checkedKing={isInCheck(turn, board) ? findKing(turn, board) : null}
          hint={key ? { r: key.fromR, c: key.fromC } : null} comparison={{}} onMove={play} />
      </View>
      <View style={styles.controls}>
        {solved ? (
          <GameButton label={remaining.length ? s.review.anotherMate : onNext ? s.practice.next : s.practice.retry} size="sm" variant="mint"
            style={styles.button} onPress={() => {
              if (!remaining.length && onNext) return onNext();
              if (!remaining.length) setPuzzle(finishPuzzle(before));
              setAttempt(null);
            }} />
        ) : (
          <GameButton label={s.daily.hint} variant="white" size="sm" style={styles.button}
            disabled={hint || !!attempt} onPress={() => setHint(true)} />
        )}
        <GameButton label={s.review.watchWin} variant="white" size="sm" style={styles.button} onPress={onWatch} />
      </View>
      {solved && rematch ? (
        <View style={[styles.controls, styles.lastRow]}>
          <GameButton label={s.review.close} variant="white" size="sm" style={styles.exit} onPress={onClose} />
          {rematch}
        </View>
      ) : <GameButton label={s.review.close} size="sm" style={styles.close} onPress={onClose} />}
    </>
  );
}

function Replay({ before, move, after, reduced, height }: BoardProps & Scene) {
  const s = useStrings();
  const [frame, setFrame] = useState<'auto' | 'before' | 'after'>(reduced ? 'after' : 'auto');
  const end = frame === 'after';

  // 처음 한 번만 자동 재생한다. 직접 장면을 고르면 그 상태로 멈춘다.
  useEffect(() => {
    if (frame !== 'auto') return;
    const timer = setTimeout(() => setFrame('after'), 950);
    return () => clearTimeout(timer);
  }, [frame]);

  return (
    <>
      <MoveLine before={before} move={move} after={after} />
      <View style={{ height }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ChessBoard key={reduced ? frame : 'play'} board={end ? after : before}
          sideToMove={end ? 'b' : 'w'} lastMove={end ? move : null} checkedKing={end && isInCheck('b', after) ? findKing('b', after) : null}
          hint={end ? null : { r: move.fromR, c: move.fromC }} comparison={{}} interactive={false} onMove={() => {}} />
      </View>
      <View style={styles.controls}>
        <GameButton label={s.tactics.before} variant={end ? 'white' : 'mint'} size="sm" style={styles.button} onPress={() => setFrame('before')} />
        <GameButton label={s.tactics.after} variant={end ? 'mint' : 'white'} size="sm" style={styles.button} onPress={() => setFrame('after')} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { backgroundColor: 'rgba(46, 42, 58, 0.55)' },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 14 },
  card: { width: '100%', maxWidth: 366, paddingVertical: 16 },
  tabs: { flexDirection: 'row', marginHorizontal: 12, borderRadius: 14, padding: 3, backgroundColor: palette.panelInner },
  tab: { flex: 1, borderRadius: 11, justifyContent: 'center', minHeight: 44, paddingHorizontal: 4 },
  selected: { backgroundColor: palette.sun },
  tabText: { fontSize: 15, textAlign: 'center' },
  title: { fontSize: 21, textAlign: 'center', marginHorizontal: 8 },
  line: { flexDirection: 'row', alignSelf: 'center', alignItems: 'center', gap: 9, backgroundColor: palette.sunLight, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 3, marginTop: 8 },
  coordinate: { fontSize: 18 },
  message: { minHeight: 38, marginHorizontal: 12, backgroundColor: palette.blueLight },
  miss: { backgroundColor: palette.redLight },
  prompt: { fontSize: 14, flexShrink: 1, textAlign: 'center' },
  controls: { flexDirection: 'row', gap: 8, marginHorizontal: 16 },
  button: { flex: 1, minHeight: 44, paddingHorizontal: 4 },
  close: { marginHorizontal: 16, marginTop: 8, minHeight: 44 },
  lastRow: { marginTop: 8 },
  exit: { width: '32%', paddingHorizontal: 2, minHeight: 44 },
  rematch: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 4,
    backgroundColor: palette.sun, borderColor: palette.ink, borderWidth: 3, borderBottomWidth: 5, borderRadius: 14 },
  pressed: { marginTop: 2, borderBottomWidth: 3 },
  caption: { flex: 1, alignItems: 'center' },
  name: { fontSize: 13, textAlign: 'center' },
  action: { fontSize: 15, textAlign: 'center' },
});
