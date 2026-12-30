import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { Text } from '../ui/Text';
import { type BoardTheme, streakReward, themeUnlockedBy } from '../ui/boardThemes';

function Swatch({ theme }: { theme: BoardTheme }) {
  return (
    <View style={styles.swatch}>
      {[theme.light, theme.dark, theme.dark, theme.light].map((color, index) => (
        <View key={index} style={{ width: '50%', height: '50%', backgroundColor: color }} />
      ))}
    </View>
  );
}

// 연속 풀이 일수와 영구 보상은 별개다. 연속 기록이 끊겨도 이미 연 판은 남는다.
export function StreakTrack({ streak, achievements, before, celebrate = false }: {
  streak: number;
  achievements: Record<string, string>;
  before?: Record<string, string>;
  celebrate?: boolean;
}) {
  const strings = useStrings();
  const { earned, next } = streakReward(achievements, before);
  const target = earned ?? next;
  const pop = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!celebrate || streak > 7) return;
    pop.setValue(0.4);
    const animation = Animated.spring(pop, { toValue: 1, friction: 4, tension: 130, useNativeDriver: Platform.OS !== 'web' });
    animation.start();
    return () => animation.stop();
  }, [celebrate, streak]);

  if (!target) return null;
  const name = strings.themes.names[target.theme.id];
  const caption = earned ? strings.themes.unlockedToast(name) :
    `${strings.achievements.items[target.achievement].title} → ${strings.themes.reward(name)}`;
  return (
    <View style={styles.track} accessible accessibilityLabel={`${strings.daily.streak(streak)}. ${caption}`}>
      <View style={styles.days}>
        <View style={styles.rail} />
        {Array.from({ length: 7 }, (_, index) => {
          const day = index + 1;
          const board = themeUnlockedBy('streak_' + day);
          const done = day <= streak;
          return (
            <Animated.View key={day} style={[
              styles.day, done && styles.done,
              day === streak && { transform: [{ scale: pop }] },
            ]}>
              {board && (!done || earned?.theme.id === board.id) ? <Swatch theme={board} /> : <Text style={styles.number}>{done ? '★' : day}</Text>}
            </Animated.View>
          );
        })}
      </View>
      <Text style={styles.caption}>{caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { alignSelf: 'stretch', gap: 5, marginTop: 8 },
  days: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rail: { position: 'absolute', left: 12, right: 12, height: 3, backgroundColor: palette.ink },
  day: { width: 26, height: 26, alignItems: 'center', justifyContent: 'center', borderRadius: 13, borderWidth: 2, borderColor: palette.ink, backgroundColor: palette.cream },
  done: { backgroundColor: palette.mint },
  number: { fontSize: 14, textAlign: 'center' },
  swatch: { width: 16, height: 16, borderRadius: 4, overflow: 'hidden', flexDirection: 'row', flexWrap: 'wrap', borderWidth: 1, borderColor: palette.ink },
  caption: { textAlign: 'center', fontSize: 14 },
});
