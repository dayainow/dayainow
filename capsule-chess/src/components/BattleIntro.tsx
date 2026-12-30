import React, { useEffect, useRef } from 'react';
import { Animated, Modal, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { opponentFor, stageInCapsule } from '../campaign/league';
import { type RivalRecord, rivalLine, scoreLine } from '../campaign/rivalry';
import type { Stage } from '../campaign/stages';
import { feedback } from '../feedback/feedback';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { DialogBox } from '../ui/DialogBox';
import { GameButton } from '../ui/GameButton';
import { Panel } from '../ui/Panel';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';
import { fonts } from '../ui/fonts';
import { useModalPresence } from '../ui/modalPresence';
import { RivalTag } from './RivalTactics';

const NATIVE = Platform.OS !== 'web';

// VS 글자에 잉크 외곽선을 두르는 방법: 잉크 글자를 사방으로 조금씩 밀어 깔고 그 위에 노란 글자
const OUTLINE: [number, number][] = [[-3, 0], [3, 0], [0, -3], [0, 3], [-2, -2], [2, -2], [-2, 2], [2, 2], [0, 6]];

// 단계 시작 화면: 레드(상대)와 블루(나)가 양쪽에서 미끄러져 들어오고 VS가 튀어나옴
export function BattleIntro({ visible, stage, record, bestMoves, onStart }: {
  visible: boolean; stage: Stage; record?: RivalRecord; bestMoves?: number; onStart: () => void;
}) {
  const strings = useStrings();
  const { height } = useWindowDimensions();
  useModalPresence(visible);
  const insets = useSafeAreaInsets();
  const available = height - insets.top - insets.bottom;
  const compact = available < 740;
  const hero = compact
    ? Math.min(94, Math.max(54, Math.round((available - 350) / 3)))
    : Math.min(150, Math.round((available - 470) / 2.2));
  const vsSize = compact && styles.smallVs;
  const halo = { width: hero + 16, height: hero + 16, borderRadius: (hero + 16) / 2 };
  const enter = useRef(new Animated.Value(0)).current;
  const vs = useRef(new Animated.Value(0)).current;
  const opponent = opponentFor(stage);
  const name = strings.league.opponents[opponent.index];
  const lineup = stage.removed.length
    ? strings.league.without(stage.removed.map(code => strings.pieces[code[1] as keyof typeof strings.pieces]).join('·'))
    : strings.league.fullTeam;

  useEffect(() => {
    if (!visible) return;
    enter.setValue(0);
    vs.setValue(0);
    feedback.versus();
    Animated.sequence([
      Animated.timing(enter, { toValue: 1, duration: 380, useNativeDriver: NATIVE }),
      Animated.spring(vs, { toValue: 1, friction: 4, tension: 120, useNativeDriver: NATIVE }),
    ]).start();
  }, [visible]);

  const slide = (from: number) => ({
    opacity: enter,
    transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
  });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onStart} statusBarTranslucent navigationBarTranslucent>
      <View style={styles.root}>
        <View style={styles.redHalf} />
        <ScrollView contentContainerStyle={[styles.content, {
          paddingTop: insets.top + (compact ? 12 : 32),
          paddingBottom: insets.bottom + (compact ? 12 : 24),
        }]} showsVerticalScrollIndicator={false}>
          <View style={styles.top}>
            <Panel style={styles.label}>
              <Text style={styles.labelText}>
                {strings.league.stageLabel(stage.world, stageInCapsule(stage))}
                {opponent.isMaster ? ` · ${strings.league.master}` : ''}
              </Text>
            </Panel>
          </View>

          {/* 위에서 아래로: 레드(오른쪽) → VS → 블루(왼쪽). 화면 높이가 달라도 겹치지 않게 차례로 쌓음 */}
          <View style={styles.stage}>
            <Animated.View style={[styles.red, compact && styles.redRow, slide(160)]}>
              <View style={[styles.halo, halo]}>
                <PieceImage piece={opponent.avatar} size={hero} />
              </View>
              <Panel style={[styles.plate, styles.opponent, compact && styles.smallPlate]}>
                <Text style={styles.plateText}>
                  {name} <Text style={[styles.plateText, { color: palette.redDark }]}>{strings.league.level(opponent.level)}</Text>
                </Text>
                <RivalTag kind={stage.ai.style} />
              </Panel>
            </Animated.View>

            <Animated.View style={[styles.vs, compact && styles.compactVs, { transform: [{ rotate: '-8deg' }, { scale: vs }] }]}>
              {OUTLINE.map(([x, y], i) => (
                <Text key={i} style={[styles.vsText, vsSize, styles.vsInk, { transform: [{ translateX: x }, { translateY: y }] }]}>
                  VS
                </Text>
              ))}
              <Text style={[styles.vsText, vsSize]}>VS</Text>
            </Animated.View>

            <Animated.View style={[styles.blue, compact && styles.blueRow, slide(-160)]}>
              <View style={[styles.halo, halo]}>
                <PieceImage piece="wP" size={hero} />
              </View>
              <Panel style={[styles.plate, compact && styles.smallPlate]}>
                <Text style={styles.plateText}>{record ? scoreLine(strings, record) : strings.battle.me}</Text>
                {bestMoves !== undefined && <Text style={styles.best}>{strings.campaign.bestMoves(bestMoves)}</Text>}
              </Panel>
            </Animated.View>
          </View>

          <View style={styles.bottom}>
            <DialogBox compact={compact} text={`“${rivalLine(strings, opponent.index, record)}”\n${strings.campaign.starTarget(stage.par)}\n${lineup}`} />
            <GameButton label={record?.last === 'lose' ? strings.rivalry.revenge : strings.league.start} onPress={onStart} />
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.blue, overflow: 'hidden' },
  // 대각선으로 나뉜 레드 영역 (아래 테두리가 잉크 경계선)
  redHalf: { position: 'absolute', left: '-40%', width: '180%', top: '-45%', height: '92%', backgroundColor: palette.red, borderBottomWidth: 7, borderColor: palette.ink, transform: [{ rotate: '-12deg' }] },
  content: { flexGrow: 1, gap: 6 },
  top: { alignItems: 'center', paddingHorizontal: 10 },
  label: { paddingHorizontal: 16, paddingVertical: 6 },
  labelText: { fontSize: 16 },
  stage: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 14 },
  red: { alignSelf: 'flex-end', alignItems: 'center' },
  blue: { alignSelf: 'flex-start', alignItems: 'center' },
  redRow: { flexDirection: 'row-reverse', gap: 5 },
  blueRow: { flexDirection: 'row', gap: 5 },
  smallPlate: { flexShrink: 1, marginTop: 0, paddingHorizontal: 8 },
  halo: { backgroundColor: 'rgba(255,255,255,0.25)', alignItems: 'center', justifyContent: 'center' },
  plate: { marginTop: -8, paddingHorizontal: 14, paddingVertical: 5 },
  opponent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  plateText: { fontSize: 17, flexShrink: 1 },
  best: { fontSize: 14, color: palette.mintDark, textAlign: 'center' },
  // 위아래 몬스터와 살짝 겹치게 해서 맞붙는 느낌
  vs: { alignSelf: 'center', marginTop: -4, marginBottom: -36, zIndex: 2 },
  vsText: { fontFamily: fonts.number, fontSize: 76, lineHeight: 92, color: palette.sun },
  smallVs: { fontSize: 48, lineHeight: 58 },
  compactVs: { marginTop: -4, marginBottom: -4 },
  vsInk: { position: 'absolute', color: palette.ink },
  bottom: { paddingHorizontal: 16, gap: 12 },
});
