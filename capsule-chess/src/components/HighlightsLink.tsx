import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { DEMO_STAGES, FULL_GAME } from '../demo/edition';
import { useStrings } from '../i18n/LanguageProvider';
import type { Highlight } from '../puzzles/highlights';
import { palette } from '../theme';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';

export const visibleHighlights = (items: Highlight[]) => items.filter(item => FULL_GAME || item.stageId <= DEMO_STAGES);

export function HighlightsLink({ items }: { items: Highlight[] }) {
  const s = useStrings();
  const count = visibleHighlights(items).length;
  if (!count) return null;
  const label = s.review.myPuzzles + ' · ' + count;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push('/highlights')}
      style={({ pressed }) => [styles.link, pressed && { opacity: 0.7 }]}>
      <PieceImage piece="wN" size={30} />
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.arrow}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: 'stretch', minHeight: 44, paddingHorizontal: 12, flexDirection: 'row', gap: 8,
    alignItems: 'center', backgroundColor: palette.mintLight, borderRadius: 15, borderWidth: 2, borderColor: palette.ink },
  label: { flex: 1, fontSize: 16 },
  arrow: { color: palette.mintDark, fontSize: 24 },
});
