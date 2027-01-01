import React from 'react';
import { StyleSheet, View } from 'react-native';
import { palette } from '../theme';
import { PieceImage } from './PieceImage';
import { Text } from './Text';

// 도장 별을 모두 모은 기념 배지. 옷장에서 스킨을 바꾸면 배지 속 나이트도 따라 바뀐다.
export function PracticeBadge({ size }: { size: number }) {
  const rim = size >= 100 ? 3 : 2;
  const coin = Math.round(size * 0.82);
  return (
    <View aria-hidden style={{ width: size, height: size, alignItems: 'center' }}>
      {[-1, 1].map(side => (
        <View key={side} style={[styles.tail, {
          width: size * 0.26, height: size * 0.43, bottom: rim,
          left: size * (0.37 + side * 0.17), borderWidth: rim,
          transform: [{ rotate: `${-side * 17}deg` }],
        }]} />
      ))}
      <View style={[styles.coin, { width: coin, height: coin, borderRadius: coin / 2, borderWidth: rim, borderBottomWidth: rim * 2 }]}>
        <View style={[styles.center, { width: size * 0.64, height: size * 0.64, borderRadius: size * 0.32 }]}>
          <PieceImage piece="wN" size={size * 0.58} />
        </View>
      </View>
      <View style={[styles.stars, { top: size * 0.68, width: size * 0.58, height: size * 0.21, borderRadius: size * 0.12 }]}>
        {[0.12, 0.18, 0.12].map((scale, i) => (
          <Text key={i} allowFontScaling={false} style={{ color: palette.sun, fontSize: size * scale, lineHeight: size * 0.2 }}>★</Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tail: { position: 'absolute', backgroundColor: palette.red, borderColor: palette.ink, borderRadius: 4 },
  coin: { backgroundColor: palette.sun, borderColor: palette.ink, alignItems: 'center', justifyContent: 'center' },
  center: { backgroundColor: palette.sunLight, alignItems: 'center', justifyContent: 'center' },
  stars: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', backgroundColor: palette.ink },
});
