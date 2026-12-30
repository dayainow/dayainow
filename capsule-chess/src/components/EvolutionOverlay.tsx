import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Modal, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { feedback } from '../feedback/feedback';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { DialogBox } from '../ui/DialogBox';
import { GameButton } from '../ui/GameButton';
import { PieceImage, usePieceSkin } from '../ui/PieceImage';
import { skinScene } from '../ui/skinScenes';
import { useReducedMotion } from '../ui/useReducedMotion';
import { Text } from '../ui/Text';
import { hardShadow } from '../ui/textShadow';
import { useModalPresence } from '../ui/modalPresence';

const NATIVE = Platform.OS !== 'web';
const STAGE = 200; // 가운데 몬스터 크기
const RAYS = 12;
const SPARKLES: [string, string][] = [['8%', '24%'], ['82%', '21%'], ['8%', '54%'], ['84%', '51%'], ['34%', '64%'], ['64%', '66%']];

// 배경이 있는 세트는 폰이 한 번 움츠렸다가 퀸으로 자라난다.
export function EvolutionOverlay({ side, onClose }: { side: 'w' | 'b' | null; onClose: () => void }) {
  const strings = useStrings();
  const scene = skinScene(usePieceSkin().skin);
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const compact = height < 700;
  const flicker = useRef(new Animated.Value(0)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const [revealed, setRevealed] = useState(false);
  useModalPresence(!!side);

  useEffect(() => {
    if (!side) return;
    if (reduced) {
      reveal.setValue(1);
      setRevealed(true);
      feedback.evolve();
      return;
    }
    setRevealed(false);
    flicker.setValue(0);
    reveal.setValue(0);
    const toggle = (to: number, ms: number) => Animated.timing(flicker, { toValue: to, duration: ms, useNativeDriver: NATIVE });
    const intro = scene ? [toggle(1, 210)] : [
      toggle(1, 180), toggle(0, 180),
      toggle(1, 130), toggle(0, 130),
      toggle(1, 90), toggle(0, 90),
      toggle(1, 70),
    ];
    const sequence = Animated.sequence([
      Animated.delay(250), ...intro,
      Animated.spring(reveal, { toValue: 1, friction: scene ? 7 : 5, tension: 90, useNativeDriver: NATIVE }),
    ]);
    sequence.start(({ finished }) => {
      if (!finished) return;
      setRevealed(true);
      feedback.evolve();
    });
    const rays = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: NATIVE }));
    if (!scene) rays.start();
    return () => { sequence.stop(); rays.stop(); };
  }, [side, reduced, scene]);

  if (!side) return null;
  const team = side === 'w' ? { bg: palette.blue, dark: palette.blueDark } : { bg: palette.red, dark: palette.redDark };

  return (
    <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.root, { backgroundColor: scene?.sky ?? team.bg }]}>
        {scene ? <>
          <View style={[styles.ground, { backgroundColor: scene.ground }]} />
          <Image source={scene.stage} resizeMode="stretch" style={[styles.scenery, {
            height: Math.max(230, width * 0.71),
            transform: [{ translateY: compact ? -43 : 0 }],
          }]} />
          <Text style={[styles.title, compact && styles.smallTitle, styles.sceneTitle]}>{strings.evolution.title}</Text>
        </> : <>
          <Animated.View style={[styles.rays, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
            {Array.from({ length: RAYS }, (_, i) => (
              <View key={i} style={[styles.ray, { transform: [{ rotate: `${(i * 180) / RAYS}deg` }] }]} />
            ))}
          </Animated.View>
          <View style={[styles.glow, compact && styles.small]} />
          {SPARKLES.map(([left, top], i) => (
            <Text key={i} style={[styles.sparkle, { left, top } as object]}>✦</Text>
          ))}
          <Text style={[styles.title, compact && styles.smallTitle, hardShadow(team.dark, 3)]}>✨ {strings.evolution.title} ✨</Text>
        </>}

        <View style={[styles.stage, compact && styles.small]}>
          {scene && <View style={styles.shadow} />}
          {scene ? (
            <Animated.View style={[styles.layer, {
              opacity: reveal.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }),
              transform: [{ scale: flicker.interpolate({ inputRange: [0, 1], outputRange: [1, 0.65] }) }],
            }]}>
              <PieceImage piece={`${side}P`} size={STAGE} />
            </Animated.View>
          ) : <>
            <Animated.View style={[styles.layer, { opacity: Animated.multiply(flicker.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })) }]}>
              <PieceImage piece={`${side}P`} size={STAGE} silhouette={palette.white} />
            </Animated.View>
            <Animated.View style={[styles.layer, { opacity: Animated.multiply(flicker, reveal.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })) }]}>
              <PieceImage piece={`${side}Q`} size={STAGE} silhouette={palette.white} />
            </Animated.View>
          </>}
          <Animated.View
            style={[styles.layer, { opacity: reveal, transform: [{ scale: reveal.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }] }]}
          >
            <PieceImage piece={`${side}Q`} size={STAGE} />
          </Animated.View>
        </View>

        {revealed && (
          <View style={[styles.bottom, compact && styles.smallBottom]}>
            <DialogBox compact={compact} text={strings.evolution.line(strings.side[side])} />
            <GameButton label={strings.evolution.continue} onPress={onClose} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  scenery: { position: 'absolute', width: '100%' },
  ground: { position: 'absolute', top: '50%', bottom: 0, width: '100%' },
  shadow: { position: 'absolute', bottom: -2, left: 33, width: 134, height: 16, borderRadius: '50%', backgroundColor: 'rgba(46,42,58,0.13)' },
  sceneTitle: { color: palette.ink, maxWidth: '94%', textAlign: 'center' },
  rays: { position: 'absolute', width: 900, height: 900, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 900, height: 46, backgroundColor: 'rgba(255,255,255,0.13)' },
  glow: { position: 'absolute', width: 260, height: 260, borderRadius: 130, backgroundColor: 'rgba(255,255,255,0.28)' },
  sparkle: { position: 'absolute', fontSize: 22, color: palette.sun },
  title: { position: 'absolute', top: '13%', fontSize: 32, color: palette.white },
  stage: { width: STAGE, height: STAGE },
  layer: { position: 'absolute', left: 0, top: 0 },
  bottom: { position: 'absolute', width: '92%', bottom: 40, gap: 14, maxWidth: 480, alignSelf: 'center' },
  small: { transform: [{ translateY: -43 }, { scale: 0.86 }] },
  smallTitle: { top: '9%', fontSize: 27 },
  smallBottom: { bottom: 24, gap: 10 },
});
