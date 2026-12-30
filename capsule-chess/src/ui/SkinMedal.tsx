import React from 'react';
import { StyleSheet, View } from 'react-native';
import { palette } from '../theme';
import { Text } from './Text';

// 첫 승을 기념하는 작은 별 메달. 수집한 스킨에만 달고 대국판에는 표시하지 않는다.
export function SkinMedal({ size = 24 }: { size?: number }) {
  const coin = Math.round(size * 0.81);
  const rim = size < 22 ? 1.5 : 2;
  return (
    <View style={{ width: coin, height: size }} aria-hidden>
      {[-1, 1].map(side => (
        <View key={side} style={[styles.ribbon, {
          width: size * 0.34, height: size * 0.46, left: coin * (side < 0 ? 0.12 : 0.46),
          transform: [{ rotate: `${-side * 18}deg` }],
        }]} />
      ))}
      <View style={[styles.coin, { width: coin, height: coin, borderRadius: coin / 2, borderWidth: rim }]}>
        <Text allowFontScaling={false} style={{ fontSize: coin * 0.65, lineHeight: coin - rim * 2 }}>★</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ribbon: { position: 'absolute', bottom: 0, backgroundColor: palette.red, borderColor: palette.ink, borderWidth: 1.5, borderRadius: 2 },
  coin: { alignItems: 'center', justifyContent: 'center', backgroundColor: palette.sun, borderColor: palette.ink },
});
