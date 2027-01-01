import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DEMO_STAGES, FULL_GAME } from '../../src/demo/edition';
import {
  CAPSULES, STARS_PER_CAPSULE, capsuleStars, hasGoldBadge, isCapsuleCleared, lastStarStage, opponentFor,
} from '../../src/campaign/league';
import { crownChance, hasCrown, nextCrownRun, scoreLine } from '../../src/campaign/rivalry';
import { STAGES, isStageUnlocked, nextStarChallenge } from '../../src/campaign/stages';
import { useStrings } from '../../src/i18n/LanguageProvider';
import { type Progress, emptyProgress, loadLatestProgress } from '../../src/storage/progress';
import { GoldBadgeAlbum } from '../../src/components/GoldBadgeAlbum';
import { GoldRematchButton } from '../../src/components/GoldRematchButton';
import { HighlightsLink } from '../../src/components/HighlightsLink';
import { RivalCrown, RivalSticker } from '../../src/components/RivalSticker';
import { ShuffleRank, rankNames } from '../../src/components/ShuffleRetryButton';
import { StarChallengeButton } from '../../src/components/StarChallengeButton';
import { palette } from '../../src/theme';
import { CapsuleBadge } from '../../src/ui/CapsuleBadge';
import { GameButton } from '../../src/ui/GameButton';
import { Panel } from '../../src/ui/Panel';
import { PieceImage } from '../../src/ui/PieceImage';
import { Text } from '../../src/ui/Text';

// 캡슐 리그 지도: 캡슐마다 배지 + 상대 5명 (마지막은 마스터)
export default function CampaignScreen() {
  const strings = useStrings();
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  const [rematch, setRematch] = useState(false);
  const [showcase, setShowcase] = useState<number | null>(null);
  const size = Math.min(56, Math.floor((useWindowDimensions().width - 78) / 5));
  const available = STAGES.filter(stage => FULL_GAME || stage.id <= DEMO_STAGES);
  const collected = available.filter(stage => progress.campaign[stage.id] > 0);
  const shiny = collected.filter(stage => progress.shiny[stage.id] === true).length;
  const crowns = collected.filter(stage => hasCrown(progress.rivals[stage.id])).length;
  const s = strings.stickers;
  const pick = rematch ? null : nextStarChallenge(progress.campaign, progress.bestMoves, available.length);
  const run = rematch ? nextCrownRun(progress, available.length) : null;
  const playBest = (id: number) => router.push({ pathname: '/campaign/[stage]', params: { stage: id, entry: 'best' } });

  useFocusEffect(
    useCallback(() => {
      loadLatestProgress().then(setProgress);
      return () => setShowcase(null);
    }, [])
  );

  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.album}>
          <Text style={styles.capsuleName}>{s.album} · {collected.length}/{available.length}</Text>
          <View style={styles.totals}>
            <Text style={styles.count}>✦ {s.shiny} {shiny}/{available.length}</Text>
            <View style={styles.crowns}>
              <RivalCrown size={20} />
              <Text style={styles.crownCount}>{strings.rivalry.crowns} {crowns}/{available.length}</Text>
            </View>
          </View>
          <Text style={styles.rule}>{s.rule}</Text>
          <View style={styles.switch}>
            <GameButton label={s.normal} onPress={() => setRematch(false)} size="sm" variant={rematch ? 'white' : 'sun'} style={styles.tab} />
            <GameButton label={s.rematch} onPress={() => setRematch(true)} size="sm" variant={rematch ? 'sun' : 'white'} disabled={!collected.length} style={styles.tab} />
          </View>
          <HighlightsLink items={progress.highlights} />
          {pick && <View style={styles.pick}>
            <StarChallengeButton pick={pick} progress={progress} onPress={() => playBest(pick.stage.id)} />
          </View>}
          {run && <View style={styles.pick}>
            <GoldRematchButton next={run} progress={progress} compact streakPlacement="heading"
              onPress={() => router.push({ pathname: '/campaign/[stage]', params: { stage: run.stage.id, entry: 'crown' } })} />
          </View>}
        </View>
        {CAPSULES.map(capsule => {
          const stages = STAGES.filter(s => s.world === capsule.id);
          const cleared = stages.filter(s => (progress.campaign[s.id] ?? 0) > 0).length;
          const earned = isCapsuleCleared(progress.campaign, capsule.id);
          const appOnly = stages[0].id > DEMO_STAGES && !FULL_GAME;
          const gold = !appOnly && hasGoldBadge(progress.campaign, capsule.id);
          const last = !appOnly && !rematch ? lastStarStage(progress.campaign, capsule.id) : undefined;
          const showStars = !appOnly && earned && !rematch;
          const starCount = '★ ' + capsuleStars(progress.campaign, capsule.id) + '/' + STARS_PER_CAPSULE;
          const heading = (
            <>
              <CapsuleBadge capsule={capsule.id} earned={earned} gold={gold} size={46} />
              <View style={styles.headerBody}>
                <Text style={styles.capsuleName}>
                  {showStars || gold ? capsule.id : strings.league.capsule(capsule.id)} · {strings.league.capsuleNames[capsule.id - 1]}
                </Text>
                <Text style={[styles.badgeName, gold && styles.openBadge]}>
                  {appOnly ? strings.demo.title : gold ? strings.league.goldBadge + ' ›'
                    : earned ? strings.league.badgeNames[capsule.id - 1] : `${cleared} / ${stages.length}`}
                </Text>
              </View>
            </>
          );
          return (
            <Panel key={capsule.id} style={styles.capsule}>
              {gold ? (
                <Pressable accessibilityRole="button" onPress={() => setShowcase(capsule.id)}
                  accessibilityLabel={[strings.league.badgeNames[capsule.id - 1], strings.league.goldBadge, starCount].join(' · ')}
                  accessibilityHint={strings.shareCard.shareBadge}
                  style={({ pressed }) => [styles.header, pressed && styles.pressed]}>
                  {heading}
                  <Text style={[styles.starCount, styles.fullStars]}>{starCount}</Text>
                </Pressable>
              ) : (
                <View style={styles.header}>
                  {heading}
                  {last && last.id !== pick?.stage.id && isStageUnlocked(progress.campaign, last.id) ? (
                    <Pressable accessibilityRole="button"
                      accessibilityLabel={[strings.league.goldBadge, strings.league.opponents[last.id - 1],
                        s.nextStar(last.par, 3)].join(' · ')}
                      accessibilityHint={s.noHelp}
                      onPress={() => router.push({ pathname: '/campaign/[stage]', params: { stage: last.id, entry: 'gold' } })}
                      style={({ pressed }) => [styles.goldButton, pressed && styles.pressed]}>
                      <Text style={styles.goldLabel}>{strings.league.goldBadge}</Text>
                      <Text style={styles.goldCount}>{starCount} ›</Text>
                    </Pressable>
                  ) : showStars && (
                    <Text style={styles.starCount}>{starCount}</Text>
                  )}
                </View>
              )}
              <View style={styles.row}>
                {stages.map(stage => {
                  const stars = progress.campaign[stage.id] ?? 0;
                  const unlocked = !appOnly && (rematch ? stars > 0 : isStageUnlocked(progress.campaign, stage.id));
                  const opponent = opponentFor(stage);
                  const foil = stars > 0 && progress.shiny[stage.id] === true;
                  const crowned = stars > 0 && hasCrown(progress.rivals[stage.id]);
                  return (
                    <Pressable
                      key={stage.id}
                      disabled={!unlocked}
                      style={styles.node}
                      onPress={() => router.push({ pathname: '/campaign/[stage]', params: {
                        stage: stage.id, ...(rematch ? { entry: 'album' } : {}),
                      } })}
                      accessibilityRole="button"
                      accessibilityLabel={`${strings.league.opponents[opponent.index]} · ${foil ? s.shiny : strings.campaign.stage(stage.id)}` +
                        (crowned ? ' · ' + strings.rivalry.crowns : '')}
                    >
                      <RivalSticker stage={stage} size={size} earned={stars > 0} shiny={foil} playable={unlocked} crowned={crowned} />
                      <Text style={[styles.stars, stars === 0 && styles.starsEmpty]}>
                        {!unlocked ? '🔒' : rematch ? foil ? '✦ ✓' : '✦ ▶' : !stars ? '▶' : '★'.repeat(stars) + '☆'.repeat(3 - stars)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {!appOnly && stages.map(stage => {
                const record = progress.rivals[stage.id];
                const best = !rematch && isStageUnlocked(progress.campaign, stage.id) ? progress.bestMoves[stage.id] : undefined;
                if (!record && !best) return null;
                const rival = opponentFor(stage);
                const revenge = record?.last === 'lose';
                const crownOrder = rematch ? record?.crownOrder : undefined;
                const challenge = !!crownOrder || crownChance(record);
                const tiebreak = !!record?.drawnOrder;
                const mix = revenge ? record.shuffle : tiebreak || rematch;
                const playable = mix ? progress.campaign[stage.id] > 0 : isStageUnlocked(progress.campaign, stage.id);
                const replayOrder = playable ? record?.lostOrder ?? record?.drawnOrder ?? crownOrder : undefined;
                const shuffleEntry = crownOrder ? 'crown-retry' : tiebreak ? 'tiebreak' : replayOrder ? 'revenge' : 'album';
                const direct = best !== undefined && !revenge && !tiebreak && !challenge;
                const name = strings.league.opponents[rival.index];
                const score = record ? scoreLine(strings, record) : null;
                const action = revenge ? strings.rivalry.revenge : tiebreak ? strings.rivalry.decider
                  : challenge ? strings.rivalry.crownTry
                  : direct ? strings.campaign.bestMoves(best) : '';
                const label = replayOrder ? [name, score, action, s.sameSetup].join(' · ')
                  : direct ? [name, score, strings.campaign.retryBest(best)].filter(Boolean).join(' · ') : undefined;
                return (
                  <Pressable key={stage.id} style={({ pressed }) => [styles.match, !!replayOrder && styles.withRank,
                    (revenge || tiebreak || challenge) && styles.highlight,
                    pressed && styles.pressed]} disabled={!playable}
                    accessibilityLabel={label} accessibilityHint={replayOrder ? rankNames(strings, replayOrder) : undefined}
                    accessibilityRole="button" onPress={() => direct ? playBest(stage.id) : router.push({ pathname: '/campaign/[stage]',
                      params: { stage: stage.id, ...(mix ? { entry: shuffleEntry } : {}) } })}>
                    <PieceImage piece={rival.avatar} size={replayOrder ? 32 : 36} />
                    <View style={styles.headerBody}>
                      <Text style={[styles.name, !!best && styles.measuredName, !!replayOrder && styles.rematchName]}>{name}</Text>
                      {score && <Text style={styles.score}>{score}</Text>}
                      {!direct && best !== undefined && <Text style={styles.best}>{strings.campaign.bestMoves(best)}</Text>}
                    </View>
                    {replayOrder ? (
                      <View style={styles.rematch}>
                        <ShuffleRank order={replayOrder} small />
                        <Text style={styles.rematchLabel}>{action}{'\u00a0›'}</Text>
                      </View>
                    ) : playable && <Text style={[styles.action, direct && styles.best]}>{mix ? '✦ ' : ''}{action} ›</Text>}
                  </Pressable>
                );
              })}
            </Panel>
          );
        })}
      </ScrollView>
      {showcase !== null && (
        <GoldBadgeAlbum capsule={showcase} progress={progress} limit={available.length}
          onClose={() => setShowcase(null)}
          onPlay={id => {
            setShowcase(null);
            router.push({ pathname: '/campaign/[stage]', params: { stage: id, entry: 'album' } });
          }} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  content: { padding: 16, gap: 16, alignSelf: 'center', width: '100%', maxWidth: 480 },
  capsule: { padding: 12, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerBody: { flex: 1 },
  capsuleName: { fontSize: 18 },
  badgeName: { fontSize: 14, color: palette.inkSoft },
  openBadge: { color: '#225FA6', fontSize: 15 },
  starCount: { fontSize: 14, color: '#835300' },
  fullStars: { backgroundColor: palette.sunLight, paddingVertical: 4, paddingHorizontal: 7, borderRadius: 10 },
  goldButton: { minHeight: 46, maxWidth: '42%', borderRadius: 12, borderColor: palette.ink, borderWidth: 2,
    borderBottomWidth: 4, paddingHorizontal: 7, paddingVertical: 3, backgroundColor: palette.sun,
    alignItems: 'center', justifyContent: 'center' },
  goldLabel: { fontSize: 13, textAlign: 'center' },
  goldCount: { fontSize: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  node: { alignItems: 'center', gap: 3 },
  match: { flexDirection: 'row', alignItems: 'center', padding: 6, gap: 6, backgroundColor: palette.bg, borderRadius: 14 },
  withRank: { gap: 4 },
  highlight: { backgroundColor: palette.sunLight },
  name: { fontSize: 16 },
  score: { fontSize: 14, color: '#494459' },
  action: { maxWidth: '42%', textAlign: 'right', color: '#225FA6', fontSize: 16 },
  rematch: { width: 106, alignItems: 'center', gap: 3 },
  rematchLabel: { textAlign: 'center', color: '#225FA6', fontSize: 14, letterSpacing: -0.2 },
  rematchName: { fontSize: 14 },
  measuredName: { fontSize: 15 },
  best: { color: palette.mintDark, fontSize: 13 },
  pick: { alignSelf: 'stretch', marginTop: 6 },
  pressed: { opacity: 0.75 },
  album: { alignItems: 'center', gap: 4 },
  rule: { fontSize: 14, textAlign: 'center', color: palette.inkSoft },
  totals: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 12, rowGap: 2 },
  count: { fontSize: 15, color: palette.mintDark },
  crowns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  crownCount: { fontSize: 15, color: '#845313' },
  switch: { alignSelf: 'stretch', flexDirection: 'row', gap: 8, marginTop: 6 },
  tab: { flexGrow: 1, flexShrink: 1, paddingHorizontal: 9 },
  stars: { fontSize: 12, color: palette.star, letterSpacing: 1 },
  starsEmpty: { color: palette.blueDark },
});
