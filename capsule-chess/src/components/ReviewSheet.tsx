import React, { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { track } from '../analytics';
import type { Move } from '../engine/chessEngine';
import { type TimelineStep, type TurningPoint, buildTimeline, findTurningPoint, squareName } from '../game/review';
import type { Snapshot } from '../game/useChessGame';
import type { Strings } from '../i18n';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { GameButton } from '../ui/GameButton';
import { Panel } from '../ui/Panel';
import { Text } from '../ui/Text';
import { useModalPresence } from '../ui/modalPresence';
import { MiniBoard, type SquareMark } from './MiniBoard';
import { MODAL_SWAP_MS } from './ShareCard';

type Board = (string | null)[][];
type PieceType = keyof Strings['pieces'];

type Props = {
  visible: boolean;
  timeline: TimelineStep[]; // 열 때 한 번 만든 한 판의 흐름
  finalBoard: Board;
  source: 'ranked' | 'play' | 'stage';
  onClose: () => void;
};

type ReviewData = { timeline: TimelineStep[]; finalBoard: Board };

// 결과 창 → 복기 → 결과 창. 창 두 개를 겹쳐 띄우지 않도록 하나를 닫고 잠깐 뒤에 다른 하나를 엶 (iOS)
export const useReview = (game: { history: Snapshot[]; lastMove: Move | null; board: Board }) => {
  const [data, setData] = useState<ReviewData | null>(null);
  const [hideResult, setHideResult] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const open = () => {
    const next = { timeline: buildTimeline(game.history, game.lastMove), finalBoard: game.board };
    setHideResult(true);
    timer.current = setTimeout(() => setData(next), MODAL_SWAP_MS);
  };
  const close = () => {
    setData(null);
    timer.current = setTimeout(() => setHideResult(false), MODAL_SWAP_MS);
  };
  // 새 판을 시작할 때
  const reset = () => {
    clearTimeout(timer.current);
    setData(null);
    setHideResult(false);
  };
  return { data, hideResult, canOpen: game.history.length > 0, open, close, reset };
};

// 복기: 판을 한 수씩 다시 보고, 가장 아쉬웠던 수(승부처)와 더 좋은 수를 알려 줌
export function ReviewSheet({ visible, timeline, finalBoard, source, onClose }: Props) {
  const strings = useStrings();
  const pieceName = (piece: string | null | undefined) => (piece ? strings.pieces[piece[1] as PieceType] : '');
  useModalPresence(visible);
  const { width } = useWindowDimensions();
  const boardSize = Math.min(300, width - 88);
  const [point, setPoint] = useState<TurningPoint | null | undefined>(undefined); // undefined = 분석 중
  const [position, setPosition] = useState(0); // 0 = 시작, k = k번째 수를 둔 뒤
  const [focus, setFocus] = useState(false); // 승부처 장면을 보는 중

  // 창이 먼저 뜨도록 한 박자 쉬고 계산 (5×5라 한 판 전체도 금방 끝남)
  useEffect(() => {
    if (!visible) return;
    setPoint(undefined);
    const timer = setTimeout(() => {
      const found = findTurningPoint(timeline);
      setPoint(found);
      setFocus(!!found);
      setPosition(found ? found.index : timeline.length);
      track('review_open', { source, moves: timeline.length, mistake: !!found });
    }, 60);
    return () => clearTimeout(timer);
  }, [visible]);

  const boardAt = (k: number): Board => (k < timeline.length ? timeline[k].before : finalBoard);
  const showingPoint = focus && point;
  const board = showingPoint ? timeline[point.index].before : boardAt(position);
  const marks: SquareMark[] = showingPoint
    ? [
        { r: point.played.fromR, c: point.played.fromC, color: palette.red, fill: true },
        { r: point.played.toR, c: point.played.toC, color: palette.red },
        { r: point.best.fromR, c: point.best.fromC, color: palette.mint, fill: true },
        { r: point.best.toR, c: point.best.toC, color: palette.mint },
      ]
    : position > 0
      ? [
          { r: timeline[position - 1].move.fromR, c: timeline[position - 1].move.fromC, color: palette.sun, fill: true },
          { r: timeline[position - 1].move.toR, c: timeline[position - 1].move.toC, color: palette.sun },
        ]
      : [];

  const step = (delta: number) => {
    setFocus(false);
    setPosition(p => Math.max(0, Math.min(timeline.length, (showingPoint ? point.index : p) + delta)));
  };

  // 승부처 설명: 몇 번째 내 수였는지 + 둔 수 / 더 좋은 수
  const insight = (found: TurningPoint) => {
    const before = timeline[found.index].before;
    const moveNumber = timeline.slice(0, found.index + 1).filter(s => s.side === 'w').length;
    const r = strings.review;
    const bestWhy =
      found.bestReason === 'mate' ? r.bestMate : found.bestReason === 'capture' ? r.bestCapture(pieceName(found.bestCaptured)) : r.bestBetter;
    const playedWhy =
      found.playedReason === 'mated' ? r.playedMated : found.playedReason === 'hangs' ? r.playedHangs(pieceName(found.playedLost)) : r.playedWorse;
    return (
      <Panel color={palette.sunLight} style={styles.insight}>
        <Text style={styles.insightTitle}>{r.turningPoint(moveNumber)}</Text>
        <View style={styles.line}>
          <Text style={[styles.lineHead, { color: palette.red }]}>
            {r.played(pieceName(before[found.played.fromR][found.played.fromC]), squareName(found.played.fromR, found.played.fromC), squareName(found.played.toR, found.played.toC))}
          </Text>
          <Text style={styles.lineBody}>{playedWhy}</Text>
        </View>
        <View style={styles.line}>
          <Text style={[styles.lineHead, { color: palette.mintDark }]}>
            {r.best(pieceName(before[found.best.fromR][found.best.fromC]), squareName(found.best.fromR, found.best.fromC), squareName(found.best.toR, found.best.toC))}
          </Text>
          <Text style={styles.lineBody}>{bestWhy}</Text>
        </View>
      </Panel>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.overlay}>
        <Panel style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            <View style={styles.header}>
              <Text style={styles.title}>{strings.review.title}</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={strings.review.close}>
                <Text style={styles.closeX}>✕</Text>
              </Pressable>
            </View>

            {point === undefined ? (
              <Text style={styles.status}>{strings.review.analyzing}</Text>
            ) : point ? (
              insight(point)
            ) : (
              <Panel color={palette.mintLight} style={styles.insight}>
                <Text style={styles.insightTitle}>{strings.review.clean}</Text>
              </Panel>
            )}

            <View style={styles.boardWrap}>
              <MiniBoard board={board} size={boardSize} marks={marks} />
            </View>

            {showingPoint ? (
              <View style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: palette.red }]} />
                <Text style={styles.legendText}>{strings.review.legendPlayed}</Text>
                <View style={[styles.swatch, { backgroundColor: palette.mint }]} />
                <Text style={styles.legendText}>{strings.review.legendBest}</Text>
              </View>
            ) : null}

            <View style={styles.controls}>
              <GameButton label="◀" onPress={() => step(-1)} variant="white" size="sm" accessibilityLabel={strings.review.previous} style={styles.stepButton} />
              <Text style={styles.counter}>{strings.review.step(showingPoint ? point.index : position, timeline.length)}</Text>
              <GameButton label="▶" onPress={() => step(1)} variant="white" size="sm" accessibilityLabel={strings.review.next} style={styles.stepButton} />
            </View>
            {point && !showingPoint ? (
              <GameButton label={strings.review.showTurningPoint} onPress={() => setFocus(true)} variant="sun" size="sm" />
            ) : null}
            <GameButton label={strings.review.close} onPress={onClose} variant="white" size="sm" />
          </ScrollView>
        </Panel>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(46, 42, 58, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 380, maxHeight: '94%', padding: 0 },
  content: { padding: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 24 },
  closeX: { fontSize: 22, color: palette.inkSoft, paddingHorizontal: 4 },
  status: { fontSize: 16, color: palette.inkSoft, textAlign: 'center', paddingVertical: 18 },
  insight: { paddingHorizontal: 14, paddingVertical: 10, gap: 6 },
  insightTitle: { fontSize: 17 },
  line: { gap: 1 },
  lineHead: { fontSize: 15 },
  lineBody: { fontSize: 14, color: palette.ink },
  boardWrap: { alignItems: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 4, borderWidth: 2, borderColor: palette.ink },
  legendText: { fontSize: 13, color: palette.inkSoft, marginRight: 8 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  stepButton: { minWidth: 64 },
  counter: { fontSize: 16, fontVariant: ['tabular-nums'], minWidth: 64, textAlign: 'center' },
});
