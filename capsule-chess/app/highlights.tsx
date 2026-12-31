import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { opponentFor } from '../src/campaign/league';
import { crownChance, hasCrown, rematchLine, type RivalRecord } from '../src/campaign/rivalry';
import { getStage } from '../src/campaign/stages';
import { visibleHighlights } from '../src/components/HighlightsLink';
import { MiniBoard } from '../src/components/MiniBoard';
import { RivalCrown } from '../src/components/RivalSticker';
import { WinningMove, rematchAction } from '../src/components/WinningMove';
import { simulateMove } from '../src/engine/chessEngine';
import { useStrings } from '../src/i18n/LanguageProvider';
import { HIGHLIGHT_LIMIT, PIN_LIMIT, canRematchHighlight, highlightStatus, nextUnfinished, pinnedRematch, unpackHighlight, type Highlight } from '../src/puzzles/highlights';
import { loadLatestProgress, setHighlightPinned } from '../src/storage/progress';
import { palette } from '../src/theme';
import { GameButton } from '../src/ui/GameButton';
import { Panel } from '../src/ui/Panel';
import { PieceImage } from '../src/ui/PieceImage';
import { Text } from '../src/ui/Text';
import { useReducedMotion } from '../src/ui/useReducedMotion';

export default function HighlightsScreen() {
  const s = useStrings();
  const reduced = useReducedMotion();
  const scroll = useRef<ScrollView>(null);
  const [saved, setSaved] = useState<Highlight[]>();
  const [pinError, setPinError] = useState<string>();
  const full = (saved?.filter(item => item.pinned).length ?? 0) >= PIN_LIMIT;
  const items = useMemo(() => saved && visibleHighlights(saved).sort((a, b) =>
    Number(!!b.pinned) - Number(!!a.pinned)), [saved]);
  const [campaign, setCampaign] = useState<Record<string, number>>({});
  const [bestMoves, setBestMoves] = useState<Record<string, number>>({});
  const [rivals, setRivals] = useState<Record<string, RivalRecord>>({});
  const [selection, select] = useState<{ position: string; mode: 'puzzle' | 'replay' } | null>(null);
  const index = selection ? items?.findIndex(item => item.position === selection.position) ?? -1 : -1;
  useFocusEffect(useCallback(() => {
    let active = true;
    loadLatestProgress().then(progress => {
      if (!active) return;
      setCampaign(progress.campaign);
      setBestMoves(progress.bestMoves);
      setRivals(progress.rivals);
      setSaved(progress.highlights);
      setPinError(undefined);
    });
    return () => { active = false; select(null); };
  }, []));
  const togglePin = async (item: Highlight) => {
    const updated = await setHighlightPinned(item.position, !item.pinned);
    setPinError(updated ? undefined : item.position);
    if (!updated) return;
    setSaved(updated);
    if (!item.pinned) scroll.current?.scrollTo({ y: 0, animated: !reduced });
  };
  const rematch = ({ stageId, position }: Highlight) => {
    select(null);
    router.push({ pathname: '/campaign/[stage]', params: { stage: stageId, entry: 'highlight', position } });
  };
  const current = items?.[index] ? unpackHighlight(items[index]) : null;
  const statuses = useMemo(() => items?.map(highlightStatus) ?? [], [items]);
  const next = index < 0 ? undefined : nextUnfinished(statuses, index);
  const complete = statuses.length > 0 && statuses.every(status => status.done);

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <PieceImage piece="wQ" size={38} />
          <View style={styles.introText}>
            <Text style={styles.note}>{s.review.savedWins(HIGHLIGHT_LIMIT)}</Text>
            <Text style={styles.tip}>{full ? s.review.pinsFull : s.review.pinTip(PIN_LIMIT)}</Text>
          </View>
        </View>
        {items?.map((item, i) => {
          const { before } = unpackHighlight(item);
          const rival = opponentFor(getStage(item.stageId)!);
          const name = s.league.opponents[rival.index];
          const detail = s.campaign.stage(item.stageId) + ' · ' + (item.shuffle ? s.stickers.rematch : s.stickers.normal);
          const { found, total, done } = statuses[i];
          const match = pinnedRematch(item, items, campaign, bestMoves);
          const record = rivals[item.stageId];
          const line = match && rematchLine(s, record);
          const crown = hasCrown(record) || crownChance(record);
          const challenge = match?.best && match.target
            ? match.target < match.best ? s.campaign.beatBest(match.best, match.target) : s.campaign.retryBest(match.best)
            : undefined;
          const play = rematchAction(item, s);
          const action = done ? '✓ ' + s.practice.retry : found ? s.daily.resume + ' · ' + found + '/' + total : s.review.finishPuzzle + ' ▶';
          return (
            <Panel key={item.position} color={item.pinned ? palette.cream : palette.white} style={styles.card}>
              <Pressable accessibilityRole="button" onPress={() => select({ position: item.position, mode: 'puzzle' })}
                accessibilityLabel={[s.review.myPuzzles, i + 1, name, detail].join(' · ')}
                accessibilityHint={done ? s.practice.solved + ' ' + s.practice.retry : action}
                style={({ pressed }) => [styles.row, pressed && styles.dim]}>
                <MiniBoard board={before} size={88} />
                <View style={styles.body}>
                  <View style={styles.rival}>
                    <PieceImage piece={rival.avatar} size={26} />
                    <Text style={styles.name}>{name}</Text>
                  </View>
                  <Text style={styles.detail}>{detail}</Text>
                  <Text style={[styles.play, found > 0 && styles.resume, done && styles.done]}>{action}</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityState={{ selected: !!item.pinned }}
                accessibilityLabel={[item.pinned ? s.review.unpin : s.review.pin, i + 1, name, detail].join(' · ')}
                disabled={full && !item.pinned} onPress={() => togglePin(item)}
                style={({ pressed }) => [styles.pin, pressed && styles.dim, full && !item.pinned && styles.disabled]}>
                <Text style={[styles.heart, item.pinned && styles.pinned]}>{item.pinned ? '♥' : '♡'}</Text>
              </Pressable>
              {pinError === item.position && <Text accessibilityRole="alert" style={styles.error}>{s.review.pinFailed}</Text>}
              {line && (
                <View style={[styles.rivalry, crown && styles.crown]}>
                  {crown && <RivalCrown size={22} />}
                  <Text style={styles.rivalryLabel}>{line}</Text>
                </View>
              )}
              {match && (
                <Pressable accessibilityRole="button" accessibilityLabel={[play, i + 1, name, detail, challenge].filter(Boolean).join(' · ')}
                  accessibilityHint={[line, challenge && s.stickers.noHelp].filter(Boolean).join(' · ') || undefined}
                  onPress={() => rematch(item)}
                  style={({ pressed }) => [styles.button, styles.match, pressed && styles.dim]}>
                  <View style={styles.matchText}>
                    <Text style={styles.matchLabel}>{play}</Text>
                    {challenge && <Text style={styles.goal}>{challenge}</Text>}
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              )}
              {item.practiced && (
                <Pressable accessibilityRole="button" accessibilityLabel={[s.review.practicedWin, i + 1, name, detail].join(' · ')}
                  accessibilityHint={s.review.winningMove} onPress={() => select({ position: item.position, mode: 'replay' })}
                  style={({ pressed }) => [styles.button, styles.replay, pressed && styles.dim]}>
                  <Text style={styles.replayLabel}>{s.review.practicedWin}</Text>
                  <Text style={styles.icon}>▶</Text>
                </Pressable>
              )}
            </Panel>
          );
        })}
        {items && (complete || !items.length || !router.canGoBack()) && (
          <GameButton label={s.league.title} variant={complete ? 'sun' : 'white'} onPress={() => router.dismissTo('/campaign')} />
        )}
      </ScrollView>
      {current && selection && items && (
        <WinningMove {...current} after={simulateMove(current.before, current.move)} reduced={reduced}
          mode={selection.mode} onClose={() => select(null)}
          onRematch={canRematchHighlight(items[index], campaign) ? () => rematch(items[index]) : undefined}
          highlight={items[index]} onProgress={updated => setSaved(list => list?.map(item =>
            item.position === updated.position ? updated : item))}
          onNext={next !== undefined ? () => select({ position: items[next].position, mode: 'puzzle' }) : undefined} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 16, gap: 12 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  introText: { flex: 1 },
  note: { fontSize: 15, lineHeight: 21 },
  tip: { fontSize: 14, lineHeight: 19, color: '#934155' },
  card: { padding: 0 },
  row: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 14 },
  dim: { opacity: 0.75 },
  pin: { position: 'absolute', top: 2, right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  heart: { fontSize: 24, lineHeight: 32, width: 32, textAlign: 'center', borderRadius: 16, overflow: 'hidden',
    backgroundColor: palette.panelInner, color: palette.inkSoft },
  pinned: { backgroundColor: palette.redLight, color: '#B42E47' },
  disabled: { opacity: 0.3 },
  error: { color: '#934155', fontSize: 14, paddingHorizontal: 12, paddingBottom: 10 },
  button: { flexDirection: 'row', alignItems: 'center', minHeight: 44,
    marginHorizontal: 10, marginBottom: 10, paddingHorizontal: 12, paddingVertical: 5, gap: 6, borderRadius: 12 },
  match: { backgroundColor: palette.mintLight },
  rivalry: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 10,
    paddingHorizontal: 8, paddingVertical: 4, marginHorizontal: 10, marginBottom: 6 },
  crown: { backgroundColor: palette.sunLight },
  rivalryLabel: { flexShrink: 1, fontSize: 14, textAlign: 'center' },
  matchText: { flex: 1, gap: 2, alignItems: 'center' },
  matchLabel: { fontSize: 16, textAlign: 'center' },
  goal: { color: palette.mintDark, fontSize: 14, textAlign: 'center' },
  chevron: { color: palette.mintDark, fontSize: 24 },
  replay: { backgroundColor: palette.blueLight },
  replayLabel: { flex: 1, textAlign: 'center', color: '#225FA6', fontSize: 15 },
  icon: { color: '#225FA6', fontSize: 16 },
  body: { flex: 1, alignItems: 'flex-start', gap: 5 },
  rival: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 34, minHeight: 30 },
  name: { flexShrink: 1, fontSize: 17 },
  detail: { color: palette.inkSoft, fontSize: 14 },
  play: { backgroundColor: palette.sunLight, borderRadius: 12, fontSize: 15, paddingVertical: 5, paddingHorizontal: 10 },
  resume: { backgroundColor: palette.blueLight, color: '#225FA6' },
  done: { backgroundColor: palette.mintLight, color: palette.mintDark },
});
