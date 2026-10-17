import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TIERS, type TierId } from '../game/ranked';
import { palette } from '../theme';
import { Text } from './Text';

// 캡슐 랭크 티어 엠블럼: 티어 색 동그라미 + 아이콘 (잉크 외곽선, 아래가 두꺼운 장난감 모양)
export function TierBadge({ tier, size = 64, dim = false }: { tier: TierId; size?: number; dim?: boolean }) {
  const { color, icon } = TIERS.find(t => t.id === tier) ?? TIERS[0];
  const border = Math.max(2.5, size / 20);
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: dim ? palette.line : color, borderWidth: border, borderBottomWidth: border * 1.8 },
      ]}
    >
      <View style={[styles.shine, { width: size * 0.18, height: size * 0.3, borderRadius: size, left: size * 0.16, top: size * 0.12 }]} />
      <Text style={[styles.icon, dim && styles.dim, { fontSize: size * 0.46, lineHeight: size * 0.6 }]}>{icon}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', borderColor: palette.ink, overflow: 'hidden' },
  shine: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.55)', transform: [{ rotate: '25deg' }] },
  icon: { textAlign: 'center' },
  dim: { opacity: 0.35 },
});
