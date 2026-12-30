import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { opponentFor } from '../src/campaign/league';
import { getStage } from '../src/campaign/stages';
import { visibleHighlights } from '../src/components/HighlightsLink';
import { MiniBoard } from '../src/components/MiniBoard';
import { WinningMove } from '../src/components/WinningMove';
import { simulateMove } from '../src/engine/chessEngine';
import { useStrings } from '../src/i18n/LanguageProvider';
import { HIGHLIGHT_LIMIT, canRematchHighlight, highlightStatus, nextUnfinished, unpackHighlight, type Highlight } from '../src/puzzles/highlights';
import { loadLatestProgress } from '../src/storage/progress';
import { palette } from '../src/theme';
import { GameButton } from '../src/ui/GameButton';
import { Panel } from '../src/ui/Panel';
import { PieceImage } from '../src/ui/PieceImage';
import { Text } from '../src/ui/Text';
import { useReducedMotion } from '../src/ui/useReducedMotion';

export default function HighlightsScreen() {
  const s = useStrings();
  const reduced = useReducedMotion();
  const [items, setItems] = useState<Highlight[]>();
  const [campaign, setCampaign] = useState<Record<string, number>>({});
  const [index, setIndex] = useState<number | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    loadLatestProgress().then(progress => {
      if (!active) return;
      setCampaign(progress.campaign);
      setItems(visibleHighlights(progress.highlights));
    });
    return () => { active = false; setIndex(null); };
  }, []));
  const current = index !== null && items?.[index] ? unpackHighlight(items[index]) : null;
  const statuses = useMemo(() => items?.map(highlightStatus) ?? [], [items]);
  const next = index === null ? undefined : nextUnfinished(statuses, index);
  const complete = statuses.length > 0 && statuses.every(status => status.done);

  return (
    <SafeAreaView edges={['bottom']} style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <PieceImage piece="wQ" size={38} />
          <Text style={styles.note}>{s.review.savedWins(HIGHLIGHT_LIMIT)}</Text>
        </View>
        {items?.map((item, i) => {
          const { before } = unpackHighlight(item);
          const rival = opponentFor(getStage(item.stageId)!);
          const name = s.league.opponents[rival.index];
          const detail = s.campaign.stage(item.stageId) + ' · ' + (item.shuffle ? s.stickers.rematch : s.stickers.normal);
          const { found, total, done } = statuses[i];
          const action = done ? '✓ ' + s.practice.retry : found ? s.daily.resume + ' · ' + found + '/' + total : s.review.finishPuzzle + ' ▶';
          return (
            <Pressable key={item.position} accessibilityRole="button" onPress={() => setIndex(i)}
              accessibilityLabel={[s.review.myPuzzles, i + 1, name, detail].join(' · ')}
              accessibilityHint={done ? s.practice.solved + ' ' + s.practice.retry : action}
              style={({ pressed }) => pressed && { opacity: 0.75 }}>
              <Panel style={styles.card}>
                <MiniBoard board={before} size={88} />
                <View style={styles.body}>
                  <View style={styles.rival}>
                    <PieceImage piece={rival.avatar} size={26} />
                    <Text style={styles.name}>{name}</Text>
                  </View>
                  <Text style={styles.detail}>{detail}</Text>
                  <Text style={[styles.play, found > 0 && styles.resume, done && styles.done]}>{action}</Text>
                </View>
              </Panel>
            </Pressable>
          );
        })}
        {items && (complete || !items.length || !router.canGoBack()) && (
          <GameButton label={s.league.title} variant={complete ? 'sun' : 'white'} onPress={() => router.dismissTo('/campaign')} />
        )}
      </ScrollView>
      {current && index !== null && items && (
        <WinningMove {...current} after={simulateMove(current.before, current.move)} reduced={reduced}
          mode="puzzle" onClose={() => setIndex(null)}
          onRematch={canRematchHighlight(items[index], campaign) ? () => {
            const { stageId, position } = items[index];
            setIndex(null);
            router.push({ pathname: '/campaign/[stage]', params: { stage: stageId, entry: 'highlight', position } });
          } : undefined}
          highlight={items[index]} onProgress={updated => setItems(list => list?.map(item =>
            item.position === updated.position ? updated : item))}
          onNext={next !== undefined ? () => setIndex(next) : undefined} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.bg },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 16, gap: 12 },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6 },
  note: { flex: 1, fontSize: 15, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 14 },
  body: { flex: 1, alignItems: 'flex-start', gap: 5 },
  rival: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: 17 },
  detail: { color: palette.inkSoft, fontSize: 14 },
  play: { backgroundColor: palette.sunLight, borderRadius: 12, fontSize: 15, paddingVertical: 5, paddingHorizontal: 10 },
  resume: { backgroundColor: palette.blueLight, color: '#225FA6' },
  done: { backgroundColor: palette.mintLight, color: palette.mintDark },
});
