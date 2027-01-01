import { type Href, router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ACHIEVEMENTS } from '../src/achievements/list';
import { track } from '../src/analytics';
import { AVAILABLE_PUZZLES, DEMO_STAGES, FULL_GAME } from '../src/demo/edition';
import { CAPSULES, STAGES_PER_CAPSULE, earnedBadges, hasGoldBadge, opponentFor } from '../src/campaign/league';
import { SKINS, type PieceSkin, nextPhotoMatch, photoRetryMatch } from '../src/campaign/skins';
import { getStage, nextStageId } from '../src/campaign/stages';
import { photoScore } from '../src/components/MedalPhoto';
import { MedalPhotoModal } from '../src/components/MedalPhotoModal';
import { RulesButton } from '../src/components/RulesButton';
import { OpeningCapsule } from '../src/components/OpeningCapsule';
import { StreakTrack } from '../src/components/StreakTrack';
import { useStrings } from '../src/i18n/LanguageProvider';
import { dailyPuzzleForKey } from '../src/puzzles/daily';
import { type Progress, applySeason, currentStreak, emptyProgress, isRankedUnlocked, loadLatestProgress, recordOnboarded, totalStars } from '../src/storage/progress';
import { seasonKey, tierFor, tierProgress } from '../src/game/ranked';
import { TierBadge } from '../src/ui/TierBadge';
import { palette } from '../src/theme';
import { LESSONS } from '../src/tutorial/lessons';
import { Alive } from '../src/ui/Alive';
import { CapsuleBadge } from '../src/ui/CapsuleBadge';
import { Chip } from '../src/ui/Chip';
import { GameButton } from '../src/ui/GameButton';
import { MascotFace } from '../src/ui/MascotFace';
import { Panel } from '../src/ui/Panel';
import { PieceImage } from '../src/ui/PieceImage';
import { Text } from '../src/ui/Text';
import { useLocalDay, useMidnightCountdown } from '../src/utils/useLocalDay';

export default function HomeScreen() {
  const strings = useStrings();
  const [progress, setProgress] = useState<Progress>(emptyProgress);
  // 저장된 기록을 읽기 전에는 환영 안내를 띄우지 않음 (이미 본 사람에게 깜빡 보이지 않게)
  const [loaded, setLoaded] = useState(false);
  const today = useLocalDay();
  const daily = useMemo(() => dailyPuzzleForKey(today), [today]);

  useFocusEffect(
    useCallback(() => {
      loadLatestProgress().then(saved => {
        setProgress(saved);
        setLoaded(true);
      });
    }, [])
  );

  const solvedToday = !!progress.daily.records[daily.dateKey]?.solved;
  const inProgress = !solvedToday && progress.daily.pending?.dateKey === today;
  const countdown = useMidnightCountdown(solvedToday);
  const streak = currentStreak(progress, daily.dateKey);
  const stars = totalStars(progress);
  const badges = earnedBadges(progress.campaign);
  const achieved = Object.keys(progress.achievements).length;
  const nextId = nextStageId(progress.campaign);
  const nextStage = nextId ? getStage(nextId) : undefined;
  const opponent = nextStage ? opponentFor(nextStage) : null;
  const limit = FULL_GAME ? Infinity : DEMO_STAGES;
  const [photoLead, setPhotoLead] = useState<PieceSkin>();
  const goldPhoto = progress.photoStars.length === SKINS.length;
  const retry = photoRetryMatch(progress, limit);
  const photo = retry ?? nextPhotoMatch(progress, limit);
  const photoGoal = photoScore(progress.photoStars) + ' · ' + (retry ? strings.stickers.sameSetup : strings.skins.nextPhotoStar);
  const photoRival = photo && strings.skins.names[photo.skin] + ' · ' + strings.league.opponents[photo.stage.id - 1];
  const lessonsDone = LESSONS.filter(l => progress.tutorial[l.id]).length;
  const isNewPlayer = lessonsDone === 0 && !progress.campaign[1];
  const rankUnlocked = isRankedUnlocked(progress);
  const rating = applySeason(progress.ranked, seasonKey(new Date())).rating;
  const rankTier = tierFor(rating);

  // 첫 캡슐 열기는 한 번만: 고르면 바로 기록하고 해당 화면으로 이동
  const finishOnboarding = (choice: 'battle' | 'learn' | 'later', href?: Href) => {
    setProgress(p => ({ ...p, onboarded: true }));
    recordOnboarded();
    track('onboarding_choice', { choice });
    if (href) router.push(href);
  };

  const openLeague = () => router.push(nextStage ? `/campaign/${nextStage.id}` : '/campaign');

  const dailyCard = (
    <Pressable key="daily" onPress={() => router.push('/daily')}>
      <Panel color={palette.sun} style={styles.daily}>
        {!solvedToday && !inProgress && (
          <Alive kind="pulse" style={styles.newTag}>
            <Text style={styles.newTagText}>NEW!</Text>
          </Alive>
        )}
        <Text style={styles.dailyKicker}>
          {strings.home.daily} #{daily.number}
        </Text>
        <Text style={styles.dailyTitle}>{solvedToday ? strings.home.done : strings.daily.mateIn(daily.mateIn)}</Text>
        <View style={styles.rowBetween}>
          <Text style={styles.dailySub}>
            {solvedToday ? strings.home.nextPuzzleIn(countdown) : streak > 0 ? strings.home.keepStreak(streak) : strings.home.startStreak}
          </Text>
          <GameButton label={solvedToday ? '✓' : `${inProgress ? strings.daily.resume : strings.home.play} ▶`} onPress={() => router.push('/daily')} variant="white" size="sm" />
        </View>
        {loaded && <StreakTrack streak={streak} achievements={progress.achievements} />}
      </Panel>
    </Pressable>
  );

  const photoCard = goldPhoto ? (
    <Pressable key="photo" accessibilityRole="button" accessibilityLabel={strings.skins.photo + ' · ' + photoScore(progress.photoStars)}
      onPress={() => setPhotoLead(progress.pieceSkin)}
      style={({ pressed }) => [styles.photo, styles.goldPhoto, pressed && styles.pressed]}>
      <View style={styles.photoBody}>
        <Text style={styles.goldScore}>{photoScore(progress.photoStars)}</Text>
        <Text style={styles.photoRival}>{strings.skins.photo}</Text>
      </View>
      <View style={styles.friends} aria-hidden>
        <PieceImage piece="wK" skin={progress.pieceSkin} size={36} />
        {SKINS.filter(id => id !== progress.pieceSkin).map(id => (
          <PieceImage key={id} piece="wP" skin={id} size={26} />
        ))}
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  ) : photo && (
    <Pressable key="photo" accessibilityRole="button" accessibilityLabel={[strings.skins.photo, photoGoal, photoRival].join(' · ')}
      onPress={() => router.push({ pathname: '/campaign/[stage]', params: {
        stage: photo.stage.id, entry: retry ? 'photo-retry' : 'medal', skin: photo.skin,
      } })} style={({ pressed }) => [styles.photo, pressed && styles.pressed]}>
      <PieceImage piece="wK" skin={photo.skin} size={38} />
      <View style={styles.photoBody}>
        <Text style={styles.photoGoal}>{photoGoal}</Text>
        <Text style={styles.photoRival}>{photoRival}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );

  const leagueCard = (
    <Pressable key="league" onPress={openLeague}>
      <Panel style={styles.league}>
        <View style={styles.opponent}>
          <Alive kind="bob" delay={700}>
            <PieceImage piece={opponent?.avatar ?? 'wK'} size={52} />
          </Alive>
        </View>
        <View style={styles.leagueBody}>
          <Text style={styles.muted} numberOfLines={2}>
            {nextStage ? `${strings.league.capsule(nextStage.world)} · ${strings.league.capsuleNames[nextStage.world - 1]}` : strings.league.title}
          </Text>
          <Text style={styles.leagueTitle}>
            {opponent ? strings.league.nextOpponent(strings.league.opponents[opponent.index]) : strings.league.allCleared}
          </Text>
          {nextStage && (
            <View style={styles.steps}>
              {Array.from({ length: STAGES_PER_CAPSULE }, (_, i) => {
                const id = (nextStage.world - 1) * STAGES_PER_CAPSULE + i + 1;
                return <View key={id} style={[styles.step, (progress.campaign[id] ?? 0) > 0 && styles.stepDone, id === nextStage.id && styles.stepNow]} />;
              })}
            </View>
          )}
        </View>
        <GameButton
          label={nextStage && nextStage.id > DEMO_STAGES && !FULL_GAME ? strings.demo.more
            : nextStage && progress.rivals[nextStage.id]?.last === 'lose' ? strings.rivalry.revenge : strings.league.battle}
          onPress={openLeague}
          variant="blue"
          size="sm"
          style={styles.leagueButton}
        />
      </Panel>
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* 작은 휴대폰에서는 스크롤 (메뉴가 잘리지 않게) */}
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.column, !!photoCard && styles.withPhoto]}>
          <View style={styles.trainer}>
            <Alive kind="hop">
              <MascotFace mood="happy" size={58} />
            </Alive>
            <View style={styles.trainerBody}>
              <View style={styles.rowBetween}>
                <Pressable style={styles.nameLink} onPress={() => router.push('/achievements')} accessibilityLabel={strings.achievements.title}>
                  <Text style={styles.trainerName}>{strings.league.trainer}</Text>
                </Pressable>
                <RulesButton source="home" />
                <Pressable style={styles.gear} onPress={() => router.push('/settings')} accessibilityLabel={strings.home.settings}>
                  <Text style={styles.gearText}>⚙️</Text>
                </Pressable>
              </View>
              <Pressable style={styles.chips} onPress={() => router.push('/achievements')} accessibilityRole="button">
                <Chip label={`🔥 ${streak}`} />
                <Chip label={`★ ${stars}`} />
                <Chip label={strings.achievements.count(achieved, ACHIEVEMENTS.length)} color={palette.sunLight} />
              </Pressable>
            </View>
          </View>

          {progress.campaign[1] ? [dailyCard, photoCard, leagueCard] : [leagueCard, photoCard, dailyCard]}

          {/* 배지 케이스 */}
          <Panel style={styles.badges}>
            <View style={styles.rowBetween}>
              <Text style={styles.sectionTitle}>🏅 {strings.league.badgeCase}</Text>
              <Pressable onPress={() => router.push('/campaign')} hitSlop={10}>
                <Text style={styles.link}>
                  {badges.length} / {CAPSULES.length} · {strings.home.allStages} ›
                </Text>
              </Pressable>
            </View>
            <View style={styles.badgeRow}>
              {CAPSULES.map(c => {
                const gold = hasGoldBadge(progress.campaign, c.id);
                return (
                  <View key={c.id} accessible={gold}
                    accessibilityLabel={gold ? strings.league.badgeNames[c.id - 1] + ' · ' + strings.league.goldBadge : undefined}>
                    <CapsuleBadge capsule={c.id} earned={badges.includes(c.id)} gold={gold} size={54} />
                  </View>
                );
              })}
            </View>
            <View style={styles.collection}>
              <Pressable accessibilityRole="button" onPress={() => router.push('/skins')} style={styles.albumLink}>
                <PieceImage piece="wQ" size={30} />
                <Text style={styles.link}>{strings.skins.title} ›</Text>
              </Pressable>
              {progress.campaign[1] > 0 && (
                <Pressable accessibilityRole="button" onPress={() => router.push('/campaign')} style={styles.albumLink}>
                  <Text style={styles.link}>{strings.stickers.back} ›</Text>
                </Pressable>
              )}
            </View>
          </Panel>

          {/* 캡슐 랭크: 티어와 점수 (리그 캡슐 1을 깨면 열림) */}
          <Pressable onPress={() => router.push(rankUnlocked ? '/ranked' : '/campaign')}>
            <Panel style={styles.league}>
              <TierBadge tier={rankTier.id} size={58} dim={!rankUnlocked} />
              <View style={styles.leagueBody}>
                <Text style={styles.muted} numberOfLines={1}>
                  {strings.ranked.title}
                </Text>
                <Text style={rankUnlocked ? styles.leagueTitle : styles.lockedText} numberOfLines={2}>
                  {rankUnlocked ? strings.ranked.homeInfo(strings.ranked.tiers[rankTier.id], rating) : strings.ranked.locked}
                </Text>
                {rankUnlocked && (
                  <View style={styles.rankBar}>
                    <View style={[styles.rankFill, { width: `${Math.round(tierProgress(rating) * 100)}%`, backgroundColor: rankTier.color }]} />
                  </View>
                )}
              </View>
              {rankUnlocked ? (
                <GameButton label={strings.ranked.play} onPress={() => router.push('/ranked')} size="sm" />
              ) : (
                <Text style={styles.lock}>🔒</Text>
              )}
            </Panel>
          </Pressable>

          {/* 작은 메뉴 3개: 배우기 · 퍼즐 도장 · 자유 대전 */}
          <View style={styles.tiles}>
            {[
              {
                key: 'learn',
                href: '/learn' as const,
                piece: 'wB',
                label: strings.home.learn,
                sub: lessonsDone === 0 ? strings.home.learnInfoNew : strings.home.learnInfo(lessonsDone, LESSONS.length),
                color: isNewPlayer ? palette.mintLight : palette.white,
              },
              {
                key: 'practice',
                href: '/practice' as const,
                piece: 'wQ',
                label: strings.practice.tile,
                sub: strings.practice.tileInfo(
                  Object.keys(progress.practice).filter(n => Number(n) <= AVAILABLE_PUZZLES).length,
                  AVAILABLE_PUZZLES
                ),
                color: palette.white,
              },
              { key: 'play', href: '/play' as const, piece: 'wN', label: strings.home.freePlay, sub: strings.home.freePlayInfo, color: palette.white },
            ].map(tile => (
              <Pressable key={tile.key} style={styles.tileWrap} onPress={() => router.push(tile.href)}>
                <Panel color={tile.color} style={styles.tile}>
                  <PieceImage piece={tile.piece} size={46} />
                  <Text style={styles.tileLabel} numberOfLines={2}>
                    {tile.label}
                  </Text>
                  <Text style={styles.tileSub} numberOfLines={3}>
                    {tile.sub}
                  </Text>
                </Panel>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {goldPhoto && photoLead && (
        <MedalPhotoModal progress={progress} lead={photoLead} onPick={setPhotoLead} onClose={() => setPhotoLead(undefined)} />
      )}
      <OpeningCapsule
        visible={loaded && !progress.onboarded}
        onBattle={() => finishOnboarding('battle', { pathname: '/campaign/[stage]', params: { stage: '1', firstBattle: '1' } })}
        onLearn={() => finishOnboarding('learn', '/learn/king')}
        onLater={() => finishOnboarding('later')}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  photo: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 6,
    borderWidth: 3, borderBottomWidth: 5, borderColor: palette.ink, borderRadius: 15, backgroundColor: palette.mintLight },
  goldPhoto: { backgroundColor: palette.sunLight, borderColor: '#C17C10' },
  goldScore: { fontSize: 14, color: '#704208' },
  friends: { flexDirection: 'row', alignItems: 'flex-end' },
  photoBody: { flex: 1, gap: 2 },
  photoGoal: { fontSize: 14, color: palette.mintDark },
  photoRival: { fontSize: 16 },
  arrow: { fontSize: 23, color: palette.inkSoft },
  pressed: { marginTop: 2, borderBottomWidth: 3 },
  collection: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 16 },
  albumLink: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  container: { flex: 1, backgroundColor: palette.bg },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  column: { alignSelf: 'center', width: '100%', maxWidth: 460, gap: 14 },
  withPhoto: { gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  muted: { flexShrink: 1, fontSize: 14, color: palette.inkSoft },
  link: { fontSize: 14, color: palette.blueDark },
  sectionTitle: { fontSize: 17, flexShrink: 1 },

  trainer: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  nameLink: { flex: 1, justifyContent: 'center', minHeight: 40 },
  trainerBody: { flex: 1, gap: 4 },
  trainerName: { fontSize: 19 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  gear: { width: 38, height: 38, borderRadius: 19, borderWidth: 2.5, borderColor: palette.ink, backgroundColor: palette.white, alignItems: 'center', justifyContent: 'center' },
  gearText: { fontSize: 17 },

  badges: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12, gap: 10 },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-around' },

  daily: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 14, gap: 2 },
  newTag: { position: 'absolute', top: -13, right: 14, backgroundColor: palette.red, borderWidth: 2.5, borderColor: palette.ink, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 1 },
  newTagText: { fontSize: 13, color: palette.white },
  dailyKicker: { fontSize: 15, color: '#7A5B00' },
  dailyTitle: { fontSize: 27 },
  dailySub: { flexShrink: 1, fontSize: 15 },

  // 글자 자리(leagueBody)가 너무 좁아지면 버튼이 아랫줄로 내려감
  league: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12 },
  opponent: { width: 62, height: 62, borderRadius: 16, borderWidth: 2.5, borderColor: palette.ink, backgroundColor: palette.redLight, alignItems: 'center', justifyContent: 'center' },
  leagueBody: { flexGrow: 1, flexShrink: 1, flexBasis: 115, gap: 3 },
  leagueButton: { marginLeft: 'auto' },
  leagueTitle: { fontSize: 18 },
  steps: { flexDirection: 'row', gap: 5, marginTop: 3 },
  step: { width: 20, height: 9, borderRadius: 5, borderWidth: 2, borderColor: palette.ink, backgroundColor: palette.white },
  stepDone: { backgroundColor: palette.mint },
  stepNow: { backgroundColor: palette.sun },
  lockedText: { fontSize: 15, color: palette.inkSoft },
  lock: { fontSize: 22, paddingHorizontal: 6 },
  rankBar: { height: 10, borderRadius: 5, borderWidth: 2, borderColor: palette.ink, backgroundColor: palette.white, overflow: 'hidden', marginTop: 4 },
  rankFill: { height: '100%' },

  tiles: { flexDirection: 'row', gap: 10 },
  tileWrap: { flex: 1 },
  tile: { alignItems: 'center', paddingHorizontal: 3, paddingTop: 8, paddingBottom: 10, minHeight: 124 },
  tileLabel: { fontSize: 16, marginTop: 2, textAlign: 'center' },
  tileSub: { fontSize: 11, color: palette.inkSoft, textAlign: 'center' },
});
