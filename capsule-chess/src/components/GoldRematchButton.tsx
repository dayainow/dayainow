import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CROWN_STREAK, goldGoalText, hasCrown, type GoldRematch } from '../campaign/rivalry';
import { useStrings } from '../i18n/LanguageProvider';
import type { Progress } from '../storage/progress';
import { palette } from '../theme';
import { Text } from '../ui/Text';
import { RivalCrown, RivalSticker } from './RivalSticker';

type Props = {
  next: GoldRematch; progress: Pick<Progress, 'shiny' | 'rivals'>;
  onPress: () => void; compact?: boolean; streakPlacement?: 'heading' | 'sticker';
};

export function GoldRematchButton({ next, progress, onPress, compact, streakPlacement }: Props) {
  const s = useStrings();
  const { stage } = next;
  const name = s.league.opponents[stage.id - 1];
  const record = progress.rivals[stage.id];
  const shiny = !!progress.shiny[stage.id];
  const target = goldGoalText(s, next, progress);
  const streak = streakPlacement && record && (
    <View style={styles.streak}>
      <RivalCrown size={18} />
      <Text style={styles.name}>{record.streak}/{CROWN_STREAK}</Text>
    </View>
  );
  const sticker = <RivalSticker stage={stage} earned shiny={shiny} crowned={hasCrown(record)} size={compact ? 34 : 40} />;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={[name, s.stickers.rematch, target].join(' · ')}
      onPress={onPress} style={({ pressed }) => [styles.play, compact && styles.compact, pressed && styles.pressed]}>
      {streakPlacement === 'sticker' ? <View style={styles.badge}>{sticker}{streak}</View> : sticker}
      <View style={styles.body}>
        <View style={styles.heading}>
          <Text style={styles.name}>{name}</Text>
          {streakPlacement === 'heading' ? streak : <Text style={styles.name}>✦ {s.stickers.rematch}</Text>}
        </View>
        <Text style={[styles.goal, compact && styles.small]}>{target}</Text>
      </View>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  play: { flexDirection: 'row', alignItems: 'center', gap: 9, borderWidth: 3, borderBottomWidth: 5,
    borderColor: palette.ink, backgroundColor: palette.mintLight, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 8 },
  compact: { paddingHorizontal: 8, paddingVertical: 5, gap: 6 },
  small: { fontSize: 14 },
  pressed: { opacity: 0.75 },
  body: { flex: 1, gap: 2 },
  heading: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 6 },
  badge: { alignItems: 'center', gap: 2 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  name: { fontSize: 13, color: palette.mintDark },
  goal: { fontSize: 16 },
  arrow: { fontSize: 24 },
});
