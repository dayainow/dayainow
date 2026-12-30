import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CAPSULES } from '../campaign/league';
import { palette } from '../theme';
import { PieceImage } from './PieceImage';
import { Text } from './Text';

// 캡슐 배지: 받기 전에는 회색 실루엣
export function CapsuleBadge({ capsule, earned, size = 52, gold = false }: {
  capsule: number; earned: boolean; size?: number; gold?: boolean;
}) {
  const info = CAPSULES[capsule - 1];
  const gilded = earned && gold;
  const pin = Math.round(size * 0.42);
  const rim = size >= 80 ? 3 : 2;
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.badge, { borderRadius: size / 2,
        backgroundColor: gilded ? palette.sun : earned ? info.color : '#E6E3EC' }]}>
        {gilded && <View style={styles.glint} />}
        <PieceImage piece={`w${info.badgePiece}`} size={size * 0.8} silhouette={earned ? undefined : '#C9C4D3'} />
      </View>
      {gilded && (
        <View aria-hidden style={[styles.pin, { width: pin, height: pin, borderRadius: pin / 2, borderWidth: rim }]}>
          <Text allowFontScaling={false} style={{ color: palette.sun, fontSize: pin * 0.65, lineHeight: pin - rim * 2 }}>★</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flex: 1, borderWidth: 3, borderBottomWidth: 5, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  glint: { position: 'absolute', width: '34%', height: '150%', backgroundColor: palette.sunLight, transform: [{ rotate: '35deg' }] },
  pin: { position: 'absolute', bottom: -1, right: -1, alignItems: 'center', justifyContent: 'center',
    borderColor: palette.sun, backgroundColor: palette.ink },
});
