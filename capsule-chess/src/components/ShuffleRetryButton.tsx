import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PieceSkin } from '../campaign/skins';
import type { Strings } from '../i18n';
import { useStrings } from '../i18n/LanguageProvider';
import { palette } from '../theme';
import { PieceImage } from '../ui/PieceImage';
import { Text } from '../ui/Text';
import { currentBoardTheme } from '../ui/boardThemes';

export const rankNames = (s: Strings, order: string) =>
  [...order].map(type => s.pieces[type as keyof typeof s.pieces]).join(', ');

// 옷장에서만 미리 보는 스킨을 지정하고 나머지는 대국의 스킨을 따른다.
export function ShuffleRank({ order, small, skin }: { order: string; small?: boolean; skin?: PieceSkin }) {
  const theme = currentBoardTheme();
  return (
    <View style={[styles.rank, small && styles.smallRank]} aria-hidden>
      {[...order].map((type, i) => (
        <View key={type} style={[small ? styles.smallCell : styles.cell, { backgroundColor: i % 2 ? theme.dark : theme.light }]}>
          <PieceImage skin={skin} piece={'w' + type} size={small ? 20 : 28} />
        </View>
      ))}
    </View>
  );
}

export function ShuffleRetryButton({ order, onPress, label }: { order: string; onPress: () => void; label?: string }) {
  const s = useStrings();
  const action = label ?? s.stickers.sameSetup;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={action}
      accessibilityHint={rankNames(s, order)} onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <ShuffleRank order={order} />
      <Text style={styles.label}>{action}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { alignItems: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 7, backgroundColor: palette.sun,
    borderRadius: 18, borderWidth: 3, borderBottomWidth: 6, borderColor: palette.ink },
  pressed: { marginTop: 3, borderBottomWidth: 3 },
  rank: { flexDirection: 'row', overflow: 'hidden', borderRadius: 9, borderWidth: 2, borderColor: palette.ink },
  cell: { width: 32, height: 30, alignItems: 'center', justifyContent: 'center' },
  smallRank: { borderRadius: 6, borderWidth: 1 },
  smallCell: { width: 20, height: 22, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 18, textAlign: 'center' },
});
