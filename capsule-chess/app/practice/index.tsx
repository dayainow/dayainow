import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AVAILABLE_PUZZLES as availableCount, FULL_GAME } from '../../src/demo/edition';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { PRACTICE_SECTIONS, hasPracticeStar, isPracticeUnlocked, nextPracticeNumber, practiceStarProgress } from '../../src/puzzles/practice';
import { type Progress, emptyProgress, loadLatestProgress } from '../../src/storage/progress';
import { HighlightsLink } from '../../src/components/HighlightsLink';
import { palette } from '../../src/theme';
import { GameButton } from '../../src/ui/GameButton';
import { Panel } from '../../src/ui/Panel';
import { PracticeBadge } from '../../src/ui/PracticeBadge';
import { Text } from '../../src/ui/Text';

// 퍼즐 도장 목록: 1수 → 2수 → 3수 구간별 번호 칸. 푼 것은 ✓, 다음 문제는 노랑, 아직 잠긴 것은 회색
export default function PracticeScreen() {
  const strings = useStrings();
  const [progress, setProgress] = useState<Progress>(emptyProgress);

  useFocusEffect(
    useCallback(() => {
      loadLatestProgress().then(setProgress);
    }, [])
  );

  const { solved, stars, nextStar } = practiceStarProgress(progress.practice, availableCount);
  const complete = stars === availableCount;
  const starCaption = complete ? strings.practice.allStars :
    stars === availableCount - 1 ? strings.practice.oneStarLeft : strings.practice.starGoal;
  const next = nextPracticeNumber(progress.practice, availableCount);

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Panel color={palette.sun} style={styles.summary}>
          <View style={styles.row}>
            {complete && <PracticeBadge size={68} />}
            <View style={styles.totals}>
              <Text style={styles.summaryText}>{next ? strings.practice.tileInfo(solved, availableCount) : FULL_GAME ? strings.practice.allSolved : strings.demo.sampleSolved}</Text>
              {solved > 0 && <Text style={styles.starCount}>★ {stars}/{availableCount} · {starCaption}</Text>}
            </View>
            {next ? <GameButton label={`#${next} ▶`} onPress={() => router.push(`/practice/${next}`)} variant="white" size="sm" /> : null}
          </View>
          {nextStar && <GameButton
            label={`★ ${strings.practice.collectStars} · #${nextStar} ▶`}
            onPress={() => router.push({ pathname: '/practice/[id]', params: { id: nextStar, starRun: '1' } })}
            variant="mint" size="sm"
          />}
          {complete && <GameButton label={`${strings.practice.trio} ▶`} variant="mint" size="sm" onPress={() => router.push('/practice/trio')} />}
        </Panel>

        <HighlightsLink items={progress.highlights} />
        {PRACTICE_SECTIONS.filter(section => section.from <= availableCount).map(section => {
          const end = Math.min(availableCount, section.to);
          return (
            <Panel key={section.mateIn} style={styles.section}>
              <Text style={styles.sectionTitle}>
                {strings.practice.section(section.mateIn)} · {section.from}–{end}
              </Text>
              <View style={styles.grid}>
                {Array.from({ length: end - section.from + 1 }, (_, i) => {
                  const n = section.from + i;
                  const done = !!progress.practice[n];
                  const star = hasPracticeStar(progress.practice[n]);
                  const open = isPracticeUnlocked(progress.practice, n);
                  return (
                    <Pressable
                      key={n}
                      accessibilityRole="button"
                      disabled={!open}
                      onPress={() => router.push(`/practice/${n}`)}
                      style={[styles.cell, done && styles.cellDone, star && styles.cellStar, n === next && styles.cellNext, !open && styles.cellLocked]}
                      accessibilityLabel={strings.practice.puzzleTitle(n) + (star ? ` · ${strings.practice.starEarned}` : '')}
                    >
                      <Text style={[styles.cellText, star && styles.star, !open && styles.cellTextLocked]}>{star ? '★' : done ? '✓' : open ? n : '·'}</Text>
                    </Pressable>
                  );
              })}
            </View>
          </Panel>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  content: { padding: 16, gap: 14, alignSelf: 'center', width: '100%', maxWidth: 480 },
  summary: { gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  totals: { flexShrink: 1, gap: 3 },
  summaryText: { fontSize: 18 },
  starCount: { fontSize: 14 },
  section: { padding: 12, gap: 10 },
  sectionTitle: { fontSize: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: 44, height: 44, borderRadius: 12, borderWidth: 2.5, borderBottomWidth: 4, borderColor: palette.ink, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  cellDone: { backgroundColor: palette.mintLight },
  cellStar: { backgroundColor: palette.ink },
  star: { color: palette.sun, fontSize: 22 },
  cellNext: { backgroundColor: palette.sun },
  cellLocked: { backgroundColor: palette.line, borderColor: '#B9C3CF' },
  cellText: { fontSize: 16 },
  cellTextLocked: { color: '#9AA6B4' },
});
