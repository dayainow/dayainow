import React from 'react';
import { StyleSheet, View } from 'react-native';
import { strings } from '../i18n';
import { GameButton } from '../ui/GameButton';

type Props = {
  canUndo: boolean;
  onUndo: () => void;
  onRestart: () => void;
  shuffle?: { on: boolean; onToggle: () => void }; // 자유 대전: 캡슐 셔플 켜고 끄기 (누르면 새 판)
};

// 보드 아래 버튼 줄: 무르기 + (셔플) + 처음부터
export function GameControls({ canUndo, onUndo, onRestart, shuffle }: Props) {
  return (
    <View style={styles.row}>
      <GameButton label={strings.game.undo} onPress={onUndo} disabled={!canUndo} variant="white" size="sm" style={styles.button} />
      {shuffle ? (
        <GameButton
          label="🔀"
          onPress={shuffle.onToggle}
          variant={shuffle.on ? 'sun' : 'white'}
          size="sm"
          accessibilityLabel={strings.game.shuffleLabel}
        />
      ) : null}
      <GameButton label={strings.game.restart} onPress={onRestart} variant="white" size="sm" style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  button: { flex: 1 },
});
