import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { findKing, isInCheck, type Move } from '../engine/chessEngine';
import { type DrillAttempt, type PracticedMove, type ReviewDrill, type TurningPoint, squareName, tryDrillMove } from '../game/review';
import type { Strings } from '../i18n';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { GameButton } from '../ui/GameButton';
import { Panel } from '../ui/Panel';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';
import { ChessBoard } from './ChessBoard';

type Props = {
  drill: ReviewDrill; league: boolean; onClose: () => void; onReview: (point: TurningPoint) => void;
  onNext: (practiced?: PracticedMove) => void;
  onPlayOn?: (solution: Move) => void;
  shuffle?: boolean;
};

const pieceName = (s: Strings, piece: string) => s.pieces[piece[1] as keyof Strings['pieces']];

function explanation(s: Strings, drill: ReviewDrill, comparison: NonNullable<DrillAttempt['comparison']>, played: boolean) {
  const r = s.review;
  if (drill.movesSaved && drill.movesSaved > 1) return played ? { message: r.missedMate(drill.moveNumber) }
    : { message: s.campaign.movesSaved(drill.movesSaved), detail: s.rivalry.practice };
  if (drill.kind === 'star' || drill.kind === 'record') return played ? { message: r.starPlayed }
    : { message: r.starSolved, detail: drill.kind === 'record' ? s.rivalry.practice : r.starSafe };
  const { original, effect, saved } = comparison;
  const { threat, playedLost } = drill.point;
  if (played) {
    if (!threat) return { message: r.playedWorse };
    const piece = original[threat.fromR][threat.fromC]!;
    const path = squareName(threat.fromR, threat.fromC) + ' → ' + squareName(threat.toR, threat.toC);
    return { piece, message: pieceName(s, piece) + ' ' + path,
      detail: playedLost ? r.playedHangs(pieceName(s, playedLost)) : r.playedMated };
  }
  const detail = saved ? r.drillSaved : undefined;
  switch (effect.kind) {
    case 'mate': return { message: s.result.checkmate };
    case 'promotion': return { message: r.drillPromotion, detail };
    case 'capture': return { piece: effect.piece, message: r.drillCapture(pieceName(s, effect.piece)), detail };
    case 'pawnStop': return { message: r.drillPawnStop(squareName(effect.r, effect.c)), detail };
    case 'check': return { message: s.check, detail };
    case 'quiet': return { message: r.drillSolved, detail };
  }
}

// 끝난 판의 복사본에 한 수만 둔다. 실전의 AI 응수·진화·전적 기록은 실행하지 않는다.
export function ReviewPractice({ drill, league, shuffle, onClose, onReview, onNext, onPlayOn }: Props) {
  const strings = useStrings();
  const r = strings.review;
  const { width, height } = useWindowDimensions();
  const [attempt, setAttempt] = useState<DrillAttempt | null>(null);
  const [hint, setHint] = useState(false);
  const [selected, setSelected] = useState(false);
  const [restart, setRestart] = useState(0);
  const [played, setPlayed] = useState(false);
  const { best } = drill.point;
  const comparison = attempt?.comparison;
  const playOn = comparison && onPlayOn;
  const finish = comparison?.effect.kind === 'mate';
  const playLabel = shuffle ? (finish ? r.practiceMate : r.practiceOn) : (finish ? r.finishDrill : r.playOn);
  const finishGoal = drill.kind === 'star' || drill.kind === 'record';
  const mateGoal = finishGoal || (league && drill.point.bestReason === 'mate');
  const practiced = league && attempt?.grade === 'solved'
    ? { before: drill.before, move: attempt.move, moveNumber: drill.moveNumber } : undefined;
  const nextLabel = drill.kind === 'record' ? strings.campaign.oneCloser(drill.moveNumber)
    : drill.kind === 'star' ? strings.campaign.retryStars : league ? strings.rivalry.revenge : strings.ranked.next;
  const tight = (playOn || finishGoal) && height < 660;
  const boardHeight = Math.min(width - 32, 380) - 6;
  const board = played && comparison ? comparison.original : attempt?.board ?? drill.before;
  const turn = attempt ? 'b' : 'w';
  const reason = comparison ? explanation(strings, drill, comparison, played) : null;
  const pointer = hint && !attempt
    ? selected ? { r: best.toR, c: best.toC } : { r: best.fromR, c: best.fromC }
    : null;
  const prompt = reason?.message ?? (attempt ? (attempt.grade === 'closer' ? r.drillCloser : r.drillMiss)
    : hint ? (selected ? strings.campaign.hintTarget : strings.campaign.hintPiece)
    : mateGoal ? r.starGoal(drill.moveNumber) : r.drillGoal);
  const detail = reason ? reason.detail : attempt?.allowsMate ? r.playedMated : null;

  const play = (move: Move) => {
    if (!attempt) setAttempt(tryDrillMove(drill, move));
  };
  const retry = () => {
    setAttempt(null);
    setSelected(false);
    setHint(false);
    setRestart(n => n + 1);
  };

  return (
    <Panel style={styles.sheet}>
      <ScrollView contentContainerStyle={[styles.content, tight && styles.tight]} showsVerticalScrollIndicator={false}>
        <View style={[styles.header, tight && styles.shortHeader]}>
          {comparison ? (
            <View style={styles.tabs}>
              {[true, false].map(original => {
                const move = original ? drill.point.played : attempt.move;
                const label = original ? r.legendPlayed : r.legendBest;
                const active = played === original;
                return (
                  <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                    accessibilityState={{ selected: active }} onPress={() => setPlayed(original)}
                    style={[styles.tab, active && styles.active, active && (original ? styles.miss : styles.success)]}>
                    <PieceImage piece={drill.before[move.fromR][move.fromC]!} size={26} />
                    <Text style={styles.tabText}>{label}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.heading}>
              <Text style={styles.title}>{drill.movesSaved === 1 ? r.starDrill : r.drillTitle(drill.moveNumber)}</Text>
              <Text style={styles.safe}>{drill.kind === 'star' ? r.starSafe : league ? strings.rivalry.practice : r.drillSafe}</Text>
            </View>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel={r.close} onPress={onClose} hitSlop={8} style={styles.close}>
            <Text style={styles.cross}>✕</Text>
          </Pressable>
        </View>
        <View style={[styles.prompt, comparison && styles.compare, comparison && styles.success,
          (played || attempt?.grade === 'miss') && styles.miss]}>
          {reason?.piece && <PieceImage piece={reason.piece} size={30} />}
          <View style={styles.copy} accessibilityLiveRegion="polite">
            <Text style={[styles.message, comparison && styles.reason]}>{prompt}</Text>
            {detail ? <Text style={styles.detail}>{detail}</Text> : null}
          </View>
        </View>
        <View style={[styles.board, { height: tight ? Math.min(boardHeight, Math.max(244, height - (playOn ? 310 : 280))) : boardHeight }]}>
          <ChessBoard
            key={played ? 'played' : restart}
            board={board}
            sideToMove={turn}
            interactive={!attempt}
            lastMove={played ? drill.point.played : attempt?.move ?? null}
            checkedKing={isInCheck(turn, board) ? findKing(turn, board) : null}
            comparison={comparison && { threat: played ? drill.point.threat : undefined }}
            hint={!played && comparison?.effect.kind === 'pawnStop' ? comparison.effect : null}
            pointer={pointer}
            onSelect={square => setSelected(square?.r === best.fromR && square.c === best.fromC)}
            onMove={play}
          />
        </View>
        {playOn && (
          <GameButton variant="mint" size="sm" style={styles.playOn}
            label={playLabel}
            onPress={() => playOn(attempt.move)} />
        )}
        <View style={styles.actions}>
          <GameButton label={r.drillShow} variant="white" size="sm" style={styles.button}
            onPress={() => onReview(finish && practiced ? { ...drill.point, best: practiced.move } : drill.point)} />
          {comparison ? (
            <GameButton label={nextLabel} size="sm" style={styles.button} onPress={() => onNext(practiced)} />
          ) : attempt ? (
            <GameButton label={r.drillAgain} size="sm" style={styles.button} onPress={retry} />
          ) : (
            <GameButton label={strings.daily.hint} size="sm" variant="mint" style={styles.button} onPress={() => setHint(true)} disabled={hint} />
          )}
        </View>
      </ScrollView>
    </Panel>
  );
}

const styles = StyleSheet.create({
  sheet: { width: '100%', maxWidth: 380, maxHeight: '94%' },
  content: { paddingHorizontal: 12, paddingVertical: 14 },
  tight: { paddingVertical: 7 },
  shortHeader: { marginBottom: 5 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  tabs: { flex: 1, flexDirection: 'row', gap: 5, marginRight: 5 },
  tab: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: palette.white, borderRadius: 13, borderColor: palette.line, borderWidth: 2, paddingHorizontal: 3 },
  active: { borderColor: palette.ink },
  tabText: { flexShrink: 1, fontSize: 14, textAlign: 'center' },
  heading: { flex: 1, gap: 3 },
  title: { fontSize: 21 },
  safe: { fontSize: 13, color: palette.inkSoft },
  close: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  cross: { fontSize: 22, color: palette.inkSoft },
  prompt: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: palette.sunLight },
  copy: { flex: 1 },
  // 설명이 한 줄 길어져도 판과 비교 버튼은 같은 자리에 둔다.
  compare: { minHeight: 68, paddingVertical: 4 },
  reason: { fontSize: 15, lineHeight: 20 },
  success: { backgroundColor: palette.mintLight },
  miss: { backgroundColor: palette.redLight },
  message: { fontSize: 16, textAlign: 'center' },
  detail: { fontSize: 13, textAlign: 'center', marginTop: 2 },
  board: { marginHorizontal: -12 },
  playOn: { minHeight: 44, marginBottom: 6, paddingHorizontal: 5 },
  actions: { flexDirection: 'row', gap: 8 },
  button: { flex: 1, paddingHorizontal: 4, minHeight: 44 },
});
