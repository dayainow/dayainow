import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { palette } from '../theme';
import { Panel } from './Panel';
import { Text } from './Text';

const TYPE_MS = 22; // 한 글자씩 나오는 속도

// RPG 대사 상자: 글자가 한 자씩 나오고, 다 나오면 ▼가 깜빡임. 누르면 바로 다 보여 줌
export function DialogBox({ text, style, compact }: { text: string; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  const chars = Array.from(text);
  const [shown, setShown] = useState(0);
  const blink = useRef(new Animated.Value(1)).current;
  const done = shown >= chars.length;

  useEffect(() => {
    setShown(0);
    const timer = setInterval(() => {
      setShown(n => {
        if (n + 1 >= chars.length) clearInterval(timer);
        return n + 1;
      });
    }, TYPE_MS);
    return () => clearInterval(timer);
  }, [text]);

  useEffect(() => {
    if (!done) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(blink, { toValue: 0.15, duration: 420, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(blink, { toValue: 1, duration: 420, useNativeDriver: Platform.OS !== 'web' }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [done]);

  return (
    <Pressable onPress={() => setShown(chars.length)} accessibilityRole="text" accessibilityLabel={text} focusable={false} style={styles.press}>
      <Panel style={[styles.box, compact && styles.smallBox, style]}>
        {/* 전체 문장으로 자리를 먼저 잡아 두어, 글자가 나오는 동안 상자 크기가 흔들리지 않게 함 */}
        <Text style={[styles.text, compact && styles.smallText, styles.ghost]}>{text}</Text>
        <View style={[styles.overlay, compact && styles.smallOverlay]}>
          <Text style={[styles.text, compact && styles.smallText]}>{chars.slice(0, shown).join('')}</Text>
        </View>
        {done && <Animated.Text style={[styles.more, { opacity: blink }]}>▼</Animated.Text>}
      </Panel>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: { outlineWidth: 0, outlineStyle: 'none' } as object,
  box: { paddingHorizontal: 16, paddingTop: 11, paddingBottom: 13 },
  smallBox: { paddingHorizontal: 12, paddingTop: 7, paddingBottom: 9 },
  smallOverlay: { left: 12, right: 12, top: 7 },
  smallText: { fontSize: 15, lineHeight: 19 },
  text: { fontSize: 17, lineHeight: 24 },
  ghost: { opacity: 0 },
  overlay: { position: 'absolute', left: 16, right: 16, top: 11 },
  more: { position: 'absolute', right: 12, bottom: 4, fontSize: 12, color: palette.red },
});
