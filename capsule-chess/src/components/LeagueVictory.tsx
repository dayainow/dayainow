import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { earnedBadges, newBadge, newGoldBadge, opponentFor, stageInCapsule } from '../campaign/league';
import { crownChance, hasCrown, rivalLine, scoreLine, type VictoryCollection } from '../campaign/rivalry';
import { SKINS, type PieceSkin, hasGrove } from '../campaign/skins';
import type { Stage, StarChallenge } from '../campaign/stages';
import { useStrings } from '../i18n/LanguageProvider';
import type { recordLeagueResult } from '../storage/progress';
import { palette } from '../theme';
import { CapsuleBadge } from '../ui/CapsuleBadge';
import { PieceImage } from '../ui/PieceImage';
import { SkinMedal } from '../ui/SkinMedal';
import { Text } from '../ui/Text';
import { useReducedMotion } from '../ui/useReducedMotion';
import { GoldRematchButton } from './GoldRematchButton';
import { ResultModal } from './ResultModal';
import { RivalCrown, RivalSticker, StickerAward } from './RivalSticker';
import { RivalTag } from './RivalTactics';
import { StarChallengeButton } from './StarChallengeButton';
import type { ShareContent } from './ShareCard';

export type LeagueWin = Awaited<ReturnType<typeof recordLeagueResult>>;

type Props = {
  visible: boolean; stage: Stage; next?: Stage; nextSkin?: PieceSkin; demoEnd: boolean;
  win: LeagueWin; stars: number; moves: number; helped: boolean; shuffle: boolean;
  practicedPiece?: string | null;
  rematch?: { previous?: number; best?: number; target?: number; onRetry: () => void; practice?: () => void };
  fromReview: boolean; onSkins: (skin: PieceSkin, photo?: boolean) => void;
  lastMedal?: { skin: PieceSkin; play: () => void };
  onNext: () => void; onShuffle: () => void; onRetry: () => void; onAlbum: () => void;
  onShare: (content: ShareContent) => void; onReview: () => void; onStarDrill?: () => void;
  onFinish?: (reduced: boolean, mode: 'replay' | 'puzzle') => void;
  nextChallenge?: { pick: StarChallenge; onPress: () => void };
  collection: VictoryCollection | null; onCollect: (id: number) => void;
};

function Link({ label, onPress, compact }: { label: string; onPress: () => void; compact: boolean }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.link, compact && styles.half]}>
      <Text style={[styles.linkLabel, compact && styles.small]}>{label}</Text>
    </Pressable>
  );
}

export function LeagueVictory({ visible, stage, next, nextSkin, demoEnd, win: { before, after }, stars, moves, helped, shuffle,
  fromReview, onSkins, onNext, onShuffle, onRetry, onAlbum, onShare, onReview, onStarDrill, nextChallenge,
  collection, onCollect, onFinish, practicedPiece, rematch: puzzle, lastMedal }: Props) {
  const s = useStrings();
  const t = s.stickers;
  const reduced = useReducedMotion();
  const gold = newGoldBadge(before.campaign, after.campaign);
  const badge = gold ?? newBadge(before.campaign, after.campaign);
  const fresh = !before.campaign[stage.id];
  const upgraded = !before.shiny[stage.id] && after.shiny[stage.id];
  const rival = opponentFor(stage);
  const record = after.rivals[stage.id];
  const challenge = !fromReview && crownChance(record);
  const crownWon = !fromReview && !hasCrown(before.rivals[stage.id]) && hasCrown(record);
  const comeback = !fromReview && before.rivals[stage.id]?.last === 'lose';
  const replayLabel = practicedPiece ? s.review.practicedComeback : s.rivalry.comeback;
  // 복기로 이겨도 원래 패배는 남는다. 무승부를 복기한 경우엔 설욕전을 권하지 않는다.
  const revenge = fromReview && !shuffle && record?.last === 'lose';
  // 금배지까지 모은 뒤에는 같은 상대에게서 더 얻을 수 있는 보상을 먼저 보여 준다.
  const goldRematch = !!gold && !nextChallenge && (challenge || !after.shiny[stage.id]);
  const retry = puzzle?.target && !onStarDrill && !nextChallenge && !goldRematch
    ? { label: s.campaign.oneCloser(puzzle.target), onPress: puzzle.onRetry, target: puzzle.target, practice: puzzle.practice } : undefined;
  // 퍼즐에서 이어 온 두 번째 승리라면 세 번째 판도 같은 배치로 둔다. 기록 재도전과는 버튼을 합친다.
  const sameCrown = challenge && puzzle && !onStarDrill && !nextChallenge ? puzzle.onRetry : undefined;
  const collect = retry || sameCrown ? undefined : collection?.next;
  const featured = revenge || !!onStarDrill || !!nextChallenge || goldRematch || !!collect || !!retry || !!sameCrown;
  const previousStars = before.campaign[stage.id] ?? 0;
  const improved = comeback && !shuffle && previousStars > 0 && stars > previousStars;
  // 셔플에서는 같은 시작판의 퍼즐 기록만 비교한다.
  const previousBest = shuffle ? puzzle?.previous : before.bestMoves[stage.id];
  const best = shuffle ? puzzle?.best : after.bestMoves[stage.id];
  const tied = puzzle && !helped && previousBest === moves;
  const firstBest = previousBest === undefined && best !== undefined;
  const retryLabel = stars < 3 ? s.campaign.retryStars : best !== undefined ? s.campaign.retryBest(best) : s.campaign.retry;
  const unlocked = upgraded && !hasGrove(before) && hasGrove(after);
  const medal = SKINS.find(id => !before.skinFirstWins[id] && after.skinFirstWins[id] === stage.id);
  const completed = collection?.justCompleted;
  const compact = useWindowDimensions().height < 640 && (!!badge || !!medal || challenge || crownWon || featured || !!completed || !!practicedPiece);
  const splitLinks = compact && !revenge;
  const tight = compact && (featured || !!gold || !!completed || comeback);
  // 작은 화면에서 설욕 장면과 퍼즐을 함께 보여 줄 때는 다음 상대의 대사를 생략한다.
  const briefPreview = !!retry || !!sameCrown || !!nextChallenge || !!collect ||
    (tight && (comeback || !!badge || !!onStarDrill || !!completed));
  const remaining = SKINS.filter(id => !after.skinFirstWins[id]);
  const suggested = lastMedal?.skin ?? (unlocked ? 'grove' : remaining[0]);
  const skinLink = lastMedal ? s.skins.playForPhoto(s.skins.names[lastMedal.skin]) :
    unlocked ? '✦ ' + s.skins.unlocked : !suggested ? s.skins.allMedals :
    suggested === 'grove' && !hasGrove(after) ? s.skins.collection : s.skins.seeSet(s.skins.names[suggested]);
  const medalCount = `${SKINS.length - remaining.length}/${SKINS.length}`;
  const openMedal = (medal || unlocked) && lastMedal ? lastMedal.play :
    medal ? () => onSkins(suggested ?? medal, !remaining.length) : undefined;
  const preview = next && !demoEnd ? opponentFor(next) : null;
  const nextLabel = preview && (collect ? t.normal + ' · ' + s.league.opponents[preview.index]
    : s.league.nextOpponent(s.league.opponents[preview.index]));
  // 같은 상대의 기록 도전과 일반전은 합친다. 셔플은 배치와 보상이 달라 둘 다 남긴다.
  const showNextChoice = featured && (!nextChallenge || (!!preview && next?.id !== nextChallenge.pick.stage.id));
  const onward = preview ? { label: t.next, onPress: onNext } : { label: t.back, onPress: onAlbum };
  const opponent = s.league.opponents[rival.index];
  const target = after.campaign[stage.id] < 3 ? s.campaign.starTarget(stage.par) : rivalLine(s, rival.index, record);
  const action = onStarDrill ? s.review.starDrill : s.rivalry.revenge;
  const rematch = (
    <Pressable accessibilityRole="button" accessibilityLabel={action}
      accessibilityHint={onStarDrill ? s.review.starGoal(stage.par) : opponent + ' · ' + target} onPress={onStarDrill ?? onRetry}
      style={({ pressed }) => [styles.challenge, styles.revenge, pressed && styles.pressed]}>
      <View style={styles.revengeHeading}>
        <PieceImage piece={onStarDrill ? 'wK' : rival.avatar} size={32} />
        <Text style={styles.revengeTitle}>{action}</Text>
        {!onStarDrill && <Text style={styles.revengeName}>{opponent}</Text>}
      </View>
      <Text style={styles.revengeGoal}>{onStarDrill ? s.review.starPreview(moves, stage.par) : target}</Text>
    </Pressable>
  );
  const nextRival = preview && next && (
    <View style={[styles.preview, compact && styles.shortPreview, featured && styles.nextButton, briefPreview && styles.briefPreview]}>
      <View style={styles.rival}>
        <PieceImage piece={preview.avatar} skin={nextSkin} size={briefPreview ? 30 : compact ? 34 : 40} />
        {!briefPreview && <RivalTag kind={next.ai.style} />}
      </View>
      <View style={styles.message}>
        <Text style={styles.name}>{nextLabel}</Text>
        {!briefPreview && <Text style={[styles.quote, compact && styles.shortQuote]}>“{rivalLine(s, preview.index, after.rivals[next.id])}”</Text>}
      </View>
      {featured && <Text style={styles.arrow}>›</Text>}
    </View>
  );
  const nextChoice = preview && nextRival ? (
    <Pressable accessibilityRole="button" accessibilityLabel={t.next}
      accessibilityHint={nextLabel ?? undefined} onPress={onNext}
      style={({ pressed }) => [styles.challenge, styles.next, pressed && styles.pressed]}>
      {nextRival}
    </Pressable>
  ) : onward;
  const shuffleAction = (retry || sameCrown) && shuffle ? t.again : t.rematch;
  const shuffleLabel = challenge && !sameCrown ? s.rivalry.crownTry + ' · ' + shuffleAction : '✦ ' + shuffleAction;
  const sameRival = '✦ ' + opponent + ' · ' + (challenge ? s.rivalry.crownTry : t.again);
  const shuffleFeatured = !sameCrown && (goldRematch || collect?.stage.id === stage.id);
  const shuffleChoice = challenge || goldRematch ? (
    <Pressable accessibilityRole="button" accessibilityLabel={shuffleLabel}
      accessibilityHint={challenge ? s.rivalry.crownPoint : t.shuffleGoal} onPress={onShuffle}
      style={({ pressed }) => [styles.challenge, goldRematch && styles.goldRematch, pressed && styles.pressed]}>
      {challenge ? <RivalCrown size={30} /> : (
        <RivalSticker stage={stage} earned shiny crowned={hasCrown(record)} size={36} />
      )}
      <View style={styles.message}>
        <Text style={styles.crownPoint}>{challenge ? s.rivalry.crownPoint : t.shuffleGoal}</Text>
        <Text style={styles.rematch}>✦ {t.rematch} ›</Text>
      </View>
    </Pressable>
  ) : { label: '✦ ' + (shuffle ? t.again : t.rematch), onPress: onShuffle };
  const title = gold ? s.shareCard.badgeTitle(s.league.goldBadge)
    : crownWon ? s.rivalry.crowned : upgraded ? t.upgraded : !next && !shuffle ? s.campaign.allCleared
    : fresh ? t.collected : shuffle ? s.result.checkmate : s.campaign.cleared;
  const keepsake: ShareContent | null = collection?.justCompleted ? {
    kind: 'badge', capsule: stage.world, earned: earnedBadges(after.campaign).length, gold: true, stickers: collection.stickers,
  } : null;
  const share = () => onShare(badge
    ? { kind: 'badge', capsule: badge, earned: earnedBadges(after.campaign).length, gold: !!gold }
    : { kind: 'stage', capsule: stage.world, step: stageInCapsule(stage), stars, moves,
        opponent, avatar: rival.avatar });

  const award = (
    <StickerAward stage={stage} campaign={after.campaign} shiny={after.shiny} rivals={after.rivals}
      gold={!!gold} stickers={collection?.stickers} animate={!reduced && (fresh || upgraded || crownWon || !!gold)} />
  );
  return (
    <ResultModal visible={visible} celebrate={!reduced} compact={compact}
      art={keepsake ? (
        <Pressable accessibilityRole="button" accessibilityLabel={s.shareCard.viewCollection}
          accessibilityHint={s.league.badgeNames[stage.world - 1] + ' · ' + s.shareCard.collectionComplete}
          onPress={() => onShare(keepsake)} style={({ pressed }) => [styles.keepsake, pressed && styles.dim]}>
          {award}
          <Text style={styles.linkLabel}>{s.shareCard.viewCollection} ›</Text>
        </Pressable>
      ) : award}
      title={title}
      extra={
        <View style={[styles.body, tight && styles.tightBody]}>
          {gold && crownWon && (
            <View style={styles.score}>
              <RivalCrown size={20} />
              <Text style={styles.reward}>{s.rivalry.crowned}</Text>
            </View>
          )}
          {crownWon && upgraded && <Text style={styles.reward}>{t.upgraded}</Text>}
          <View style={styles.score}>
            {!shuffle && <Text style={styles.stars}>
              {improved && <Text style={styles.oldStars}>{'★'.repeat(previousStars)}{'☆'.repeat(3 - previousStars)} → </Text>}
              {'★'.repeat(stars)}{'☆'.repeat(3 - stars)}
            </Text>}
            {previousBest !== undefined && best !== undefined && best < previousBest ? (
              <View style={styles.newBest}>
                <Text style={styles.best}>{s.campaign.bestChange(previousBest, best)}</Text>
                <Text style={styles.saved}>{s.campaign.movesSaved(previousBest - best)}</Text>
              </View>
            ) : (
              <Text style={tied ? styles.saved : styles.moves}>
                {tied ? s.campaign.tiedBest(moves) : firstBest ? s.campaign.bestMoves(best) : s.battle.movesUsed(moves)}
              </Text>
            )}
            {record && comeback && onFinish ? (
              <Text style={styles.result}>{scoreLine(s, record)}</Text>
            ) : record && !(compact && gold && crownWon && nextChallenge) && (
              <Text style={[styles.result, !compact && styles.fullLine]}>{fromReview ? s.rivalry.practice :
                (comeback ? s.rivalry.comeback + ' · ' : '') + scoreLine(s, record)}</Text>
            )}
          </View>
          {practicedPiece && !comeback && onFinish && (
            <Pressable accessibilityRole="button" accessibilityLabel={s.review.practicedWin}
              accessibilityHint={s.review.winningMove} onPress={() => onFinish(reduced, 'replay')}
              style={({ pressed }) => [styles.practiced, pressed && styles.dim]}>
              <PieceImage piece={practicedPiece} size={30} />
              <Text style={styles.practicedText}>{s.review.practicedWin}</Text>
              <Text style={styles.playIcon}>▶</Text>
            </Pressable>
          )}
          {record && comeback && onFinish && (
            <View style={styles.finishActions}>
              <Pressable accessibilityRole="button" accessibilityLabel={s.review.winningMove}
                accessibilityHint={replayLabel}
                onPress={() => onFinish(reduced, 'replay')} style={({ pressed }) => [styles.replay, pressed && { backgroundColor: palette.mint }]}>
                <Text style={styles.finishText}>▶ {replayLabel}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={s.review.finishPuzzle}
                onPress={() => onFinish(reduced, 'puzzle')} style={({ pressed }) => [styles.replay, styles.puzzle, pressed && { backgroundColor: palette.blue }]}>
                <Text style={[styles.finishText, styles.puzzleText]}>{s.review.finishPuzzle}</Text>
              </Pressable>
            </View>
          )}
          {openMedal ? (
            <Pressable accessibilityRole="button" style={[styles.medal, lastMedal && styles.finalMedal]}
              accessibilityLabel={skinLink + ' ›'} accessibilityHint={lastMedal ? s.skins.oneWinToPhoto + ' · ' + t.rematch
                : medal && s.skins.firstWins + ' · ' + s.skins.names[medal]}
              onPress={openMedal}>
              {medal ? <View>
                <PieceImage piece="wP" skin={medal} size={36} />
                <View style={styles.pin}><SkinMedal size={19} /></View>
              </View> : <SkinMedal size={28} />}
              <View style={styles.medalText}>
                <Text style={styles.medalTitle}>{lastMedal ? medalCount + ' · ' + s.skins.oneWinToPhoto : s.skins.firstWins + ' · ' + medalCount}</Text>
                <Text style={styles.medalLink}>{skinLink}{'\u00a0›'}</Text>
              </View>
              {suggested && <PieceImage piece="wP" skin={suggested} size={30} />}
            </Pressable>
          ) : unlocked && (
            <Pressable accessibilityRole="button" style={styles.unlock} onPress={() => onSkins('grove')}>
              <PieceImage piece="wP" skin="grove" size={32} />
              <Text style={styles.unlockLabel}>{'✦ ' + s.skins.unlocked + ' ›'}</Text>
            </Pressable>
          )}
          {!shuffle && helped && <Text style={styles.moves}>{s.campaign.helpCapped}</Text>}
          {badge && !gold && (
            <View style={[styles.badge, tight && styles.tightBadge]}>
              <CapsuleBadge capsule={badge} earned size={tight ? 32 : 36} />
              <Text style={styles.badgeName}>{s.league.badgeEarned(s.league.badgeNames[badge - 1])}</Text>
            </View>
          )}
          {!featured && nextRival}
        </View>
      }
      primary={retry || sameCrown ? (
        <View style={styles.retryGroup}>
          <Pressable accessibilityRole="button" accessibilityLabel={retry?.label ?? s.rivalry.crownTry + ' · ' + s.review.sameMatch}
            onPress={retry?.onPress ?? sameCrown}
            accessibilityHint={[opponent, sameCrown && s.rivalry.crownPoint, retry && s.stickers.noHelp].filter(Boolean).join(' · ')}
            style={({ pressed }) => [styles.challenge, styles.closeRetry, pressed && styles.pressed]}>
            {sameCrown ? <RivalCrown size={32} /> : <PieceImage piece={rival.avatar} size={36} />}
            <View style={styles.message}>
              <Text style={styles.revengeGoal}>{sameCrown ? s.rivalry.crownPoint : s.campaign.oneAway}</Text>
              <Text style={styles.retryTitle}>{retry?.label ?? s.review.sameMatch}</Text>
            </View>
            <Text style={styles.arrow}>›</Text>
          </Pressable>
          {retry?.practice && (
            <Pressable accessibilityRole="button" accessibilityLabel={s.review.starDrill} onPress={retry.practice}
              accessibilityHint={s.review.starGoal(retry.target)}
              style={({ pressed }) => [styles.challenge, styles.practice, pressed && styles.pressed]}>
              <PieceImage piece="wK" size={26} />
              <Text style={styles.practiceLabel}>{s.review.starDrill}</Text>
              <Text style={styles.revengeGoal}>{moves} → {retry.target}</Text>
            </Pressable>
          )}
        </View>
      ) : collect ? (
        <GoldRematchButton next={collect} progress={after} compact={compact} onPress={() => onCollect(collect.stage.id)} />
      ) : nextChallenge ? (
        <StarChallengeButton {...nextChallenge} progress={after} compact={compact} />
      ) : goldRematch ? shuffleChoice : featured ? rematch : onward}
      secondary={showNextChoice ? nextChoice : shuffleChoice}
      footer={
        <View style={[styles.footer, tight && styles.tightFooter]}>
          {!shuffleFeatured && (showNextChoice ? (
            <Pressable accessibilityRole="button" accessibilityLabel={collect ? sameRival : shuffleLabel}
              onPress={onShuffle}
              style={styles.shuffleLink}>
              {challenge && !sameCrown && !collect && <Text style={styles.reward}>{s.rivalry.crownPoint}</Text>}
              <Text style={[styles.linkLabel, !!collect && compact && styles.small]}>
                {collect ? sameRival : '✦ ' + shuffleAction}{'\u00a0›'}
              </Text>
              {!challenge && !after.shiny[stage.id] && <Text style={styles.reward}>{t.shuffleGoal}</Text>}
            </Pressable>
          ) : !after.shiny[stage.id] && <Text style={styles.reward}>{t.shuffleGoal}</Text>)}
          {!featured && !shuffle && stars < 3 && <Text style={styles.target}>{s.campaign.starTarget(stage.par)}</Text>}
          <View style={styles.links}>
            {!retry && !sameCrown && shuffle && puzzle && <Link compact={splitLinks} label={s.review.sameMatch} onPress={puzzle.onRetry} />}
            {!retry && !sameCrown && !revenge && !shuffle && <Link compact={splitLinks} label={retryLabel} onPress={onRetry} />}
            {!shuffle && <Link compact={splitLinks} label={badge ? s.shareCard.shareBadge : s.shareCard.share} onPress={share} />}
            <Link compact={splitLinks} label={s.review.open} onPress={onReview} />
            {(preview || nextChallenge) && <Link compact={splitLinks} label={t.back} onPress={onAlbum} />}
            {demoEnd && <Link compact={splitLinks} label={s.demo.nextCapsule} onPress={onNext} />}
          </View>
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  keepsake: { alignItems: 'center', gap: 4, backgroundColor: palette.sunLight, borderRadius: 14,
    minWidth: 244, paddingHorizontal: 5, paddingVertical: 5 },
  dim: { opacity: 0.78 },
  body: { alignSelf: 'stretch', alignItems: 'center', gap: 3 },
  tightBody: { gap: 1 },
  score: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'center', columnGap: 10, rowGap: 3, flexWrap: 'wrap', justifyContent: 'center' },
  fullLine: { width: '100%' },
  stars: { color: palette.star, fontSize: 23, letterSpacing: 1 },
  oldStars: { color: palette.inkSoft, fontSize: 16 },
  moves: { color: palette.inkSoft, fontSize: 14, textAlign: 'center' },
  newBest: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 6 },
  best: { fontSize: 15, color: palette.ink, textAlign: 'center' },
  saved: { fontSize: 14, color: palette.mintDark, backgroundColor: palette.mintLight,
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8, textAlign: 'center' },
  result: { color: palette.mintDark, fontSize: 15, textAlign: 'center' },
  finishActions: { alignSelf: 'stretch', flexDirection: 'row', gap: 6 },
  practiced: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44,
    borderRadius: 14, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: palette.blueLight },
  practicedText: { flex: 1, color: '#225FA6', fontSize: 15, textAlign: 'center' },
  playIcon: { color: '#225FA6', fontSize: 16 },
  replay: { flex: 1.55, minHeight: 42, justifyContent: 'center', borderRadius: 14, paddingHorizontal: 3, backgroundColor: palette.mintLight },
  finishText: { color: palette.mintDark, fontSize: 14, textAlign: 'center' },
  puzzle: { flex: 1, backgroundColor: palette.blueLight },
  puzzleText: { color: '#225FA6' },
  medal: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: palette.sunLight,
    paddingHorizontal: 6, paddingVertical: 3, gap: 4, minHeight: 44 },
  pin: { position: 'absolute', bottom: -2, right: -3, transform: [{ rotate: '10deg' }] },
  finalMedal: { backgroundColor: palette.mintLight },
  medalText: { flex: 1, alignItems: 'center' },
  medalTitle: { fontSize: 13, textAlign: 'center' },
  medalLink: { fontSize: 14, textAlign: 'center', color: '#225FA6' },
  unlock: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 4, minHeight: 44, paddingHorizontal: 6, borderRadius: 14, backgroundColor: palette.mintLight },
  unlockLabel: { flexShrink: 1, fontSize: 14, textAlign: 'center', color: palette.ink },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: palette.sunLight, borderRadius: 12, padding: 6 },
  tightBadge: { paddingVertical: 3 },
  badgeName: { flexShrink: 1, fontSize: 15 },
  preview: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, marginTop: 7, backgroundColor: palette.redLight, borderRadius: 14 },
  shortPreview: { padding: 6, marginTop: 2 },
  message: { flex: 1, gap: 3 },
  rival: { alignItems: 'center', gap: 2 },
  name: { fontSize: 14, color: '#9A2736' },
  quote: { fontSize: 16 },
  shortQuote: { fontSize: 14 },
  challenge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5,
    backgroundColor: palette.cream, borderColor: palette.ink, borderWidth: 3, borderBottomWidth: 5, borderRadius: 14 },
  goldRematch: { backgroundColor: palette.sunLight },
  closeRetry: { backgroundColor: palette.sun, gap: 6 },
  retryGroup: { gap: 7 },
  practice: { backgroundColor: palette.mint, minHeight: 44, gap: 6 },
  practiceLabel: { flex: 1, fontSize: 15, textAlign: 'center' },
  retryTitle: { fontSize: 17, textAlign: 'center' },
  revenge: { backgroundColor: palette.sun, flexDirection: 'column', paddingHorizontal: 5, gap: 1 },
  revengeHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 6 },
  revengeTitle: { fontSize: 17 },
  revengeName: { fontSize: 14 },
  revengeGoal: { fontSize: 13, textAlign: 'center' },
  next: { paddingHorizontal: 0, paddingVertical: 0, backgroundColor: palette.white },
  nextButton: { marginTop: 0, flex: 1, backgroundColor: palette.white },
  briefPreview: { paddingVertical: 3 },
  arrow: { fontSize: 23, color: palette.inkSoft },
  shuffleLink: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignContent: 'center', justifyContent: 'center', columnGap: 7 },
  pressed: { borderBottomWidth: 3, marginTop: 2 },
  crownPoint: { fontSize: 14, textAlign: 'center' },
  rematch: { fontSize: 15, textAlign: 'center', color: '#225FA6' },
  footer: { alignSelf: 'stretch', marginTop: 5, gap: 5 },
  tightFooter: { marginTop: 1, gap: 0 },
  reward: { fontSize: 14, textAlign: 'center', color: palette.mintDark },
  target: { fontSize: 13, textAlign: 'center', color: palette.inkSoft },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 12 },
  link: { minHeight: 36, justifyContent: 'center' },
  half: { width: '47%' },
  small: { fontSize: 13 },
  linkLabel: { fontSize: 14, color: '#225FA6', textAlign: 'center' },
});
