import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../src/analytics';
import { opponentFor } from '../src/campaign/league';
import { SKINS, type PieceSkin, hasGrove, hasMedalPhoto, lastMedalChallenge, medalChallenge, medalMatch, medalRetryMatch, skinMatch } from '../src/campaign/skins';
import { MiniBoard } from '../src/components/MiniBoard';
import { MedalPhotoModal } from '../src/components/MedalPhotoModal';
import { ShuffleRank, rankNames } from '../src/components/ShuffleRetryButton';
import { DEMO_STAGES, FULL_GAME } from '../src/demo/edition';
import { INITIAL_BOARD } from '../src/engine/chessEngine';
import { useStrings } from '../src/i18n/LanguageProvider';
import { type Progress, loadLatestProgress } from '../src/storage/progress';
import { palette } from '../src/theme';
import { GameButton } from '../src/ui/GameButton';
import { Panel } from '../src/ui/Panel';
import { PieceImage } from '../src/ui/PieceImage';
import { useSkinEquipment } from '../src/ui/useSkinEquipment';
import { SkinMedal } from '../src/ui/SkinMedal';
import { Alive } from '../src/ui/Alive';
import { skinScene } from '../src/ui/skinScenes';
import { useReducedMotion } from '../src/ui/useReducedMotion';
import { Text } from '../src/ui/Text';

const TYPES = ['K', 'Q', 'R', 'B', 'N', 'P'] as const;
const colors: Record<PieceSkin, string> = {
  dragon: '#FFEBC0', fox: '#F6E1F0', mech: '#D6F2FF',
  classic: palette.cream, stellar: '#E6E0FF', grove: palette.mintLight,
};

export default function SkinsScreen() {
  const s = useStrings();
  const { skin, equip, saving, failed } = useSkinEquipment();
  const { preview, photo } = useLocalSearchParams<{ preview?: string; photo?: string }>();
  const [showPhoto, setShowPhoto] = useState(photo === '1');
  const [choice, select] = useState<PieceSkin | undefined>(SKINS.find(id => id === preview));
  const [type, setType] = useState<typeof TYPES[number]>('K');
  const [board, setBoard] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const medals = Object.keys(progress?.skinFirstWins ?? {}).length;
  const complete = !!progress && hasMedalPhoto(progress);
  const limit = FULL_GAME ? undefined : DEMO_STAGES;
  const last = progress && medals === SKINS.length - 1 ? lastMedalChallenge(progress, limit) : null;
  const pending = progress && medalRetryMatch(progress, limit);
  const selected = choice ?? pending?.skin ?? last?.skin ?? (skin === 'classic' ? 'dragon' : skin);
  const retry = pending?.skin === selected ? pending : null;
  const retryRival = retry ? s.league.opponents[opponentFor(retry.stage).index] : '';
  const retryTitle = retry ? (retry.draw ? s.rivalry.decider : s.rivalry.revenge) + ' · ' + retryRival : '';
  const finale = last?.skin === selected;
  const firstWin = progress?.skinFirstWins[selected];
  const rematch = finale ? last : progress && (firstWin ? medalMatch : medalChallenge)(progress, selected, limit);
  const medalTitle = firstWin ? s.skins.firstOpponent(s.league.opponents[firstWin - 1])
    : rematch ? s.skins.medalChallenge(s.league.opponents[opponentFor(rematch.stage).index]) : s.skins.firstWins;
  const rematchLabel = s.skins.rematchWith(s.skins.names[selected]) + ' ›';
  const finalLabel = s.skins.playForPhoto(s.skins.names[selected]) + ' ›';
  const closePhoto = () => {
    setShowPhoto(false);
    if (photo === '1') router.setParams({ photo: undefined });
  };
  const startMedalMatch = () => {
    if (!rematch) return;
    router.push({ pathname: '/campaign/[stage]',
      params: { stage: rematch.stage.id, entry: firstWin ? 'medal' : 'medal-challenge', skin: rematch.skin } });
  };
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const desktop = width >= 840;
  // 세로로 쌓는 화면에서는 재도전 버튼과 간격을 뺀 높이로 전시 크기를 고른다.
  const availableHeight = !desktop && retry ? height - 54 : height;
  const compact = availableHeight < (desktop ? 680 : 820);
  const short = !desktop && availableHeight < 730;
  const smallCase = !desktop && availableHeight < 620 && (medals > 0 || !!rematch);
  const smallRetry = smallCase && !!retry;
  const dock = !desktop && (compact || width >= 420);
  const wide = desktop ? 462 : Math.min(width - (compact ? 20 : 28), 460);
  // 고정 버튼 위로 두 줄짜리 스킨 이름도 보이도록 작은 화면에서는 전시 공간을 줄인다.
  const pairLimit = smallRetry ? Math.max(78, availableHeight - 476)
    : smallCase ? 112 : height < 620 ? Math.max(112, height * 0.21) : availableHeight * 0.24;
  const pairHeight = Math.round(Math.min((wide - 6) * 0.6, dock ? pairLimit : wide));
  const hero = Math.round(pairHeight * (smallRetry && pairHeight < 110 ? 0.58 : 0.64));
  const buttonSize = short ? 'sm' : 'md';
  const cardSize = desktop ? 89 : height < 620 ? (smallCase ? 32 : 36) : short ? 45 : compact ? 54 : 65;
  const icon = Math.floor((wide - 43) / 6);
  const scene = skinScene(selected);
  const unlocked = !!progress && hasGrove(progress);
  const canShuffle = !!progress && progress.campaign[1] > 0;
  const match = progress && skinMatch(progress, limit, rematch?.stage.id);
  const rival = match && opponentFor(match.stage);
  const locked = selected === 'grove' && !unlocked;
  const equipped = skin === selected;
  const count = (
    <Text style={[styles.medalCount, short && styles.smallNote]}>
      {medals === SKINS.length ? '✓ ' : ''}{medals}/{SKINS.length}
    </Text>
  );

  useFocusEffect(useCallback(() => {
    let active = true;
    loadLatestProgress().then(p => {
      if (active) setProgress(p);
    });
    return () => { active = false; };
  }, []));

  const ready = !!progress;
  useEffect(() => {
    if (ready) track('skin_preview', { skin: selected });
  }, [ready, selected]);

  const actions = !progress ? null : equipped && !locked && match && rival ? (
    <View style={styles.action}>
      <View style={styles.opponent}>
        <Text style={[styles.note, short && styles.smallNote, styles.inUse]} accessibilityLiveRegion="polite">{s.themes.inUse}</Text>
        <View style={styles.divider} />
        <PieceImage skin={selected} piece={rival.avatar} size={short ? 24 : 30} />
        <Text style={[styles.rivalName, short && styles.smallNote]}>{s.league.nextOpponent(s.league.opponents[rival.index])}</Text>
      </View>
      <View style={styles.buttons}>
        <GameButton size={buttonSize} style={styles.album} label={s.skins.album} accessibilityLabel={s.stickers.back}
          variant="white" onPress={() => router.dismissTo('/campaign')} />
        <GameButton size={buttonSize} style={styles.play} label={match.shuffle ? '✦ ' + s.stickers.rematch : s.skins.play}
          onPress={() => router.push({ pathname: '/campaign/[stage]', params: { stage: match.stage.id, entry: match.shuffle ? 'album' : 'skins' } })} />
      </View>
    </View>
  ) : (
    <View style={styles.action}>
      <Text style={[styles.note, short && styles.smallNote]} accessibilityLiveRegion="polite">
        {locked ? s.skins.locked : failed === selected ? s.review.pinFailed : scene ? s.skins.bundle : s.skins.info}
      </Text>
      {locked ? (
        <GameButton size={buttonSize} label={(canShuffle ? s.stickers.rematch : s.league.title) + ' ›'} variant="white"
          onPress={() => canShuffle
            ? router.push({ pathname: '/campaign/[stage]', params: { stage: 1, entry: 'album' } })
            : router.push('/campaign/1')} />
      ) : (
        <GameButton size={buttonSize} style={styles.equip} label={s.skins.use} disabled={saving} onPress={() => equip(selected)} />
      )}
    </View>
  );

  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ScrollView contentContainerStyle={[styles.content, compact && styles.tight, smallCase && styles.smallCase, dock && styles.spread, desktop && styles.desktop]}>
        <Panel style={[styles.case, { width: wide }]}>
          <View style={[styles.display, { backgroundColor: colors[selected] }]}>
            {scene && <Image resizeMode="stretch" source={scene.stage} style={styles.art} />}
            {board ? (
              <View style={styles.onBoard}>
                <MiniBoard size={Math.min(wide - 44, compact ? 184 : 278)} board={INITIAL_BOARD} skin={selected} />
              </View>
            ) : (
              <View style={[styles.pair, { height: pairHeight }]}>
                {(['w', 'b'] as const).map(side => {
                  const figure = <PieceImage skin={selected} piece={side + type} size={hero} />;
                  return (
                    <View key={side} style={styles.figure}>
                      {scene ? (
                        <View style={[styles.shadow, { width: hero * (type === 'P' ? 0.47 : 0.63), height: hero * 0.09 }]} />
                      ) : <>
                        <View style={[styles.halo, { width: hero, height: hero, borderRadius: hero / 2,
                          backgroundColor: side === 'w' ? palette.blueLight : palette.redLight }]} />
                        <View style={[styles.base, { width: hero * 0.82, backgroundColor: side === 'w' ? palette.blue : palette.red }]} />
                      </>}
                      {reduced ? figure : <Alive kind="bob" delay={side === 'w' ? 0 : 600}>{figure}</Alive>}
                    </View>
                  );
                })}
                <Text style={styles.caption}>{s.pieces[type]}</Text>
              </View>
            )}
            <Text numberOfLines={1} style={[styles.heading, { fontSize: width < 360 ? 19 : 23 }, smallCase && styles.smallHeading]}>
              {s.skins.names[selected]}
            </Text>
          </View>
          {!board && (
            <View style={[styles.tray, smallRetry && styles.tightTray]}>
              {TYPES.map(id => (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={s.pieces[id]}
                  accessibilityState={{ selected: type === id }} onPress={() => setType(id)}
                  style={[styles.piece, type === id && styles.chosen]}>
                  <PieceImage skin={selected} piece={'w' + id} size={icon} />
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.links}>
            <Pressable style={styles.toggle} accessibilityRole="button" onPress={() => setBoard(!board)}>
              <Text style={styles.link}>{board ? s.skins.pieces : s.skins.board} ›</Text>
            </Pressable>
            <View style={styles.divider} />
            <Pressable style={styles.toggle} accessibilityRole="button"
              onPress={() => router.push({ pathname: '/skin-trial', params: { id: selected } })}>
              {scene && <Image source={scene.spark} style={styles.emblem} />}
              <Text style={styles.link}>{s.skins.trial} ›</Text>
            </Pressable>
          </View>
        </Panel>

        <View style={[styles.catalog, short && styles.tightCatalog, { width: desktop ? Math.min(424, width - wide - 60) : wide }]}>
          {retry && (
            <Pressable accessibilityRole="button" accessibilityLabel={[s.skins.names[selected], retryTitle, s.stickers.sameSetup].join(' · ')}
              accessibilityHint={rankNames(s, retry.order)} disabled={saving}
              style={({ pressed }) => [styles.rematch, styles.retry, pressed && styles.pressed]}
              onPress={() => router.push({ pathname: '/campaign/[stage]',
                params: { stage: retry.stage.id, entry: 'medal-retry', skin: retry.skin } })}>
              <ShuffleRank small order={retry.order} skin={selected} />
              <View style={styles.rematchText}>
                <Text style={[styles.rematchTitle, short && styles.smallNote]}>{smallRetry ? retryRival : retryTitle}</Text>
                <Text style={[styles.rematchLink, short && styles.smallNote]}>{s.stickers.sameSetup} ›</Text>
              </View>
            </Pressable>
          )}
          <View style={styles.medalBar}>
            {rematch ? (
              <Pressable accessibilityRole="button" accessibilityLabel={finale ? finalLabel : firstWin ? rematchLabel : medalTitle + ' · ' + rematchLabel}
                accessibilityHint={finale ? s.skins.oneWinToPhoto + ' · ' + medalTitle + ' · ' + s.stickers.rematch
                  : firstWin ? medalTitle + ' · ' + s.stickers.rematch : s.stickers.rematch}
                disabled={saving} style={({ pressed }) => [styles.medalRow, styles.rematch, !firstWin && styles.challenge, pressed && styles.pressed]}
                onPress={startMedalMatch}>
                {!((complete || retry) && smallCase) && <PieceImage skin={selected} piece={opponentFor(rematch.stage).avatar} size={short ? 32 : 40} />}
                <View style={styles.rematchText}>
                  <Text style={[styles.rematchTitle, short && styles.smallNote]}>{finale ? s.skins.oneWinToPhoto : medalTitle}</Text>
                  <Text style={[styles.rematchLink, short && styles.smallNote]}>
                    {finale ? finalLabel : complete && smallCase ? s.stickers.rematch + ' ›' : rematchLabel}
                  </Text>
                </View>
                {!complete && <View style={[styles.medalTotal, short && styles.stackTotal]}>
                  <SkinMedal size={short ? 18 : 24} />
                  {count}
                </View>}
              </Pressable>
            ) : (
              <View style={[styles.medalRow, medals > 0 && styles.medalSpace]} accessibilityLiveRegion="polite">
                <SkinMedal size={short ? 19 : 24} />
                <Text style={[styles.collection, short && styles.smallNote]}>{medalTitle}</Text>
                {!complete && count}
              </View>
            )}
            {complete && (
              <Pressable accessibilityRole="button" accessibilityLabel={s.skins.photo} accessibilityHint={s.skins.allMedals}
                style={({ pressed }) => [styles.photo, pressed && styles.pressed]} onPress={() => setShowPhoto(true)}>
                <Text style={styles.smallNote}>{s.skins.photo} ›</Text>
                {count}
              </Pressable>
            )}
          </View>
          <View style={[styles.grid, smallCase && styles.tightGrid]}>
            {SKINS.map(id => {
              const active = selected === id;
              const beaten = progress?.skinFirstWins[id];
              return (
                <Pressable key={id} accessibilityRole="button" accessibilityLabel={s.skins.names[id]}
                  accessibilityHint={beaten ? s.skins.firstOpponent(s.league.opponents[beaten - 1]) : undefined}
                  accessibilityState={{ selected: active }} onPress={() => select(id)}
                  style={[styles.tile, active && styles.selected]}>
                  <View style={[styles.portrait, smallRetry && styles.tightPortrait, { backgroundColor: colors[id] }]}>
                    <PieceImage piece="wP" skin={id} size={cardSize} />
                    {!!beaten && <View style={styles.medal}><SkinMedal size={short ? 19 : 24} /></View>}
                    {skin === id && <Text style={styles.check}>✓</Text>}
                    {id === 'grove' && !unlocked && <Text style={styles.lock}>🔒</Text>}
                  </View>
                  <Text style={[styles.name, width < 360 && styles.smallName, short && styles.shortName]}>{s.skins.names[id]}</Text>
                </Pressable>
              );
            })}
          </View>
          {!dock && actions}
        </View>
      </ScrollView>
      {dock && <View style={[styles.dock, { width: wide }]}>{actions}</View>}
      {showPhoto && complete && (
        <MedalPhotoModal progress={progress} lead={selected} onPick={select} onClose={closePhoto} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.bg },
  content: { width: '100%', alignItems: 'center', paddingVertical: 12, gap: 16 },
  tight: { gap: 8, paddingVertical: 5 },
  smallCase: { gap: 4, paddingVertical: 2 },
  spread: { flexGrow: 1, justifyContent: 'space-evenly' },
  desktop: { flexDirection: 'row', flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 24 },
  case: { overflow: 'hidden' },
  display: { alignItems: 'center' },
  art: { position: 'absolute', width: '100%', height: '100%', left: 0, top: 0 },
  heading: { position: 'absolute', top: 6, textAlign: 'center', maxWidth: '96%' },
  smallHeading: { top: 2, fontSize: 17 },
  onBoard: { paddingTop: 39, paddingBottom: 10 },
  pair: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'flex-end' },
  figure: { flex: 1, alignItems: 'center', bottom: '15%' },
  shadow: { position: 'absolute', bottom: '-1%', borderRadius: '50%', backgroundColor: 'rgba(46,42,58,0.15)' },
  halo: { position: 'absolute', top: 0, borderWidth: 4, borderColor: palette.white },
  base: { position: 'absolute', bottom: -4, height: '18%', borderRadius: '50%', borderWidth: 3, borderColor: palette.ink },
  caption: { position: 'absolute', bottom: 4, alignSelf: 'center', left: '33%', width: '34%', fontSize: 15, textAlign: 'center' },
  tray: { flexDirection: 'row', paddingHorizontal: 6, paddingTop: 6, gap: 3 },
  tightTray: { paddingTop: 2 },
  piece: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, borderWidth: 2, borderColor: 'transparent' },
  chosen: { borderColor: palette.ink, backgroundColor: palette.sunLight },
  links: { flexDirection: 'row', alignItems: 'center' },
  divider: { height: 20, width: 1, backgroundColor: palette.line },
  toggle: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, paddingHorizontal: 4 },
  link: { flexShrink: 1, color: '#225FA6', textAlign: 'center', fontSize: 16 },
  emblem: { width: 20, height: 20, marginRight: 4 },
  catalog: { gap: 10 },
  tightCatalog: { gap: 4 },
  medalBar: { flexDirection: 'row', gap: 6 },
  photo: { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.mintLight,
    borderRadius: 13, paddingHorizontal: 8, minWidth: 54, minHeight: 44 },
  medalRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 3 },
  medalSpace: { minHeight: 44 },
  medalTotal: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  stackTotal: { flexDirection: 'column', gap: 0 },
  rematch: { minHeight: 44, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: palette.sunLight, borderRadius: 13 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  challenge: { backgroundColor: palette.mintLight },
  pressed: { backgroundColor: palette.sun },
  rematchText: { flex: 1 },
  rematchTitle: { fontSize: 15 },
  rematchLink: { fontSize: 15, color: '#225FA6' },
  collection: { flex: 1, fontSize: 16 },
  medalCount: { color: palette.mintDark, fontSize: 16 },
  medal: { position: 'absolute', left: 3, top: 3, transform: [{ rotate: '-10deg' }] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  tightGrid: { rowGap: 4 },
  tile: { width: '32%', overflow: 'hidden', alignItems: 'center', backgroundColor: palette.white, borderWidth: 2,
    borderBottomWidth: 4, borderColor: palette.ink, borderRadius: 15 },
  selected: { backgroundColor: palette.sun },
  portrait: { width: '100%', alignItems: 'center', justifyContent: 'center', paddingVertical: 2 },
  tightPortrait: { paddingVertical: 1 },
  check: { position: 'absolute', right: 3, top: 3, color: palette.white, backgroundColor: palette.mintDark,
    textAlign: 'center', width: 20, height: 20, borderRadius: 10, fontSize: 15, lineHeight: 20 },
  lock: { position: 'absolute', right: 4, top: 4, fontSize: 14 },
  name: { flexGrow: 1, paddingVertical: 4, paddingHorizontal: 1, fontSize: 15, textAlign: 'center' },
  smallName: { fontSize: 13 },
  shortName: { fontSize: 12, paddingVertical: 2 },
  note: { fontSize: 15, textAlign: 'center', color: '#534F62' },
  smallNote: { fontSize: 13 },
  action: { gap: 6 },
  opponent: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  rivalName: { flexShrink: 1, fontSize: 15 },
  buttons: { flexDirection: 'row', gap: 8 },
  equip: { minHeight: 44 },
  album: { flex: 1, minHeight: 44, paddingHorizontal: 4 },
  play: { flex: 1.9, minHeight: 44, paddingHorizontal: 4 },
  dock: { alignSelf: 'center', paddingVertical: 6 },
  inUse: { color: palette.mintDark },
});
