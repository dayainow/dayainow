import React, { useEffect, useRef } from 'react';
import { Animated, Image, Platform, StyleSheet, View } from 'react-native';
import { CAPSULES, STARS_PER_CAPSULE, opponentFor } from '../campaign/league';
import type { Strings } from '../i18n';
import { CROWN_STREAK, capsuleStickers, isCompleteSet, type GoldSticker, type RivalRecord } from '../campaign/rivalry';
import type { Stage } from '../campaign/stages';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { CapsuleBadge } from '../ui/CapsuleBadge';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';

const foil = ['#FFED7F', '#FFB2CB', '#CBA9FF', '#84DFFF', '#80F4CD', '#FFF5A2'];

export function RivalCrown({ size }: { size: number }) {
  return <Image aria-hidden source={require('../../assets/pieces/crown.png')} style={{ width: size, height: size * 0.75 }} />;
}

export function CrownMeter({ streak }: { streak: number }) {
  const s = useStrings().rivalry;
  const remaining = CROWN_STREAK - streak;
  return (
    <View accessible accessibilityLabel={remaining === 1 ? s.crownPoint : s.crownRun(remaining)}
      style={[styles.meter, remaining === 1 && styles.oneLeft]}>
      <RivalCrown size={17} />
      <Text style={styles.meterCount}>{streak}/{CROWN_STREAK}</Text>
    </View>
  );
}

export function stickerTotals(s: Strings, stickers: GoldSticker[]) {
  const shiny = stickers.filter(item => item.shiny).length;
  const crowns = stickers.filter(item => item.crowned).length;
  return {
    shiny: `✦ ${s.stickers.shiny} ${shiny}/${stickers.length}`,
    crowns: `${s.rivalry.crowns} ${crowns}/${stickers.length}`,
  };
}

export function StickerTotals({ stickers, complete }: { stickers: GoldSticker[]; complete?: boolean }) {
  const totals = stickerTotals(useStrings(), stickers);
  return (
    <View style={[styles.totals, complete && styles.complete]}>
      <Text style={styles.count}>{totals.shiny}</Text>
      <RivalCrown size={17} />
      <Text style={styles.count}>{totals.crowns}</Text>
      {complete && <Text style={styles.count}>✓</Text>}
    </View>
  );
}

export function RivalSticker({ stage, earned, shiny, size, highlight = false, playable = false, crowned = false }: {
  stage: Stage; earned: boolean; shiny: boolean; size: number; highlight?: boolean; playable?: boolean; crowned?: boolean;
}) {
  const rival = opponentFor(stage);
  const color = earned ? CAPSULES[stage.world - 1].color : palette.line;
  return (
    <View>
      <View style={[styles.frame, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: color },
        !earned && (playable ? styles.ready : styles.empty), highlight && styles.highlight]}>
        {shiny && earned && (
          <View style={styles.foil}>
            {foil.map(backgroundColor => <View key={backgroundColor} style={{ flex: 1, backgroundColor }} />)}
          </View>
        )}
        <PieceImage piece={rival.avatar} size={size * 0.8} silhouette={earned || playable ? undefined : '#A5B5C9'} />
        {shiny && earned && <Text style={styles.glint}>✦</Text>}
      </View>
      {earned && crowned && <View style={styles.crown}><RivalCrown size={size * 0.48} /></View>}
    </View>
  );
}

// 같은 캡슐의 다섯 자리를 보여 주고 이번에 얻은 한 장만 찍는다.
export function StickerAward({ stage, campaign, shiny, rivals, animate, gold, stickers, showRewards }: {
  stage: Stage; campaign: Record<string, number>; shiny: Record<string, boolean>; rivals: Record<string, RivalRecord>; animate: boolean;
  gold?: boolean; stickers?: GoldSticker[]; showRewards?: boolean;
}) {
  const s = useStrings();
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!animate) return;
    pop.setValue(0.3);
    const animation = Animated.spring(pop, { toValue: 1, tension: 145, friction: 5, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [animate, pop]);
  // 별을 모두 모은 판에는 같은 자리에 완성된 금배지를 한 번만 찍는다.
  if (gold) return (
    <View style={styles.gold}>
      <Animated.View style={{ transform: [{ scale: pop }, { rotate: '-7deg' }] }}>
        <CapsuleBadge capsule={stage.world} size={60} earned gold />
      </Animated.View>
      <View style={styles.goldLabel}>
        <Text style={styles.label}>{s.league.badgeNames[stage.world - 1]}</Text>
        <Text style={styles.total}>★ {STARS_PER_CAPSULE}/{STARS_PER_CAPSULE}</Text>
      </View>
    </View>
  );
  const items = stickers ?? capsuleStickers({ campaign, shiny, rivals }, stage.world);
  const count = items.filter(item => campaign[item.stage.id] > 0).length;
  return (
    <View style={styles.award}>
      {stickers || showRewards ? <StickerTotals stickers={items} complete={isCompleteSet(stickers)} />
        : <Text style={styles.label}>{s.stickers.album} · {count}/{items.length}</Text>}
      <View style={styles.row} accessible accessibilityLabel={s.league.opponents[stage.id - 1]}>
        {items.map(({ stage: item, shiny: isShiny, crowned }) => {
          const active = item.id === stage.id;
          return (
            <Animated.View key={item.id} style={active && { transform: [{ scale: pop }, { rotate: '-7deg' }] }}>
              <RivalSticker stage={item} size={active ? 58 : 36} highlight={active}
                earned={campaign[item.id] > 0} shiny={isShiny} crowned={crowned} />
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  meter: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 5, borderRadius: 8, backgroundColor: palette.panelInner },
  oneLeft: { backgroundColor: palette.sun },
  meterCount: { fontSize: 12, lineHeight: 15 },
  totals: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  complete: { paddingHorizontal: 4, borderRadius: 10, backgroundColor: palette.sunLight },
  count: { color: '#704A09', fontSize: 14 },
  frame: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderBottomWidth: 4, borderColor: palette.ink },
  empty: { borderColor: '#C1D0E1', borderBottomWidth: 2 },
  ready: { backgroundColor: palette.sunLight },
  highlight: { borderWidth: 3, borderBottomWidth: 5 },
  foil: { position: 'absolute', width: '145%', height: '145%', flexDirection: 'row', transform: [{ rotate: '35deg' }] },
  glint: { position: 'absolute', right: 0, top: -3, fontSize: 15, color: palette.ink },
  crown: { position: 'absolute', left: -4, top: -5, transform: [{ rotate: '-14deg' }] },
  award: { alignItems: 'center', gap: 6 },
  gold: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12 },
  goldLabel: { flexShrink: 1, alignItems: 'center', gap: 3 },
  total: { color: '#835300', fontSize: 19, backgroundColor: palette.sunLight, paddingHorizontal: 10, borderRadius: 12 },
  label: { fontSize: 14, color: palette.inkSoft, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
