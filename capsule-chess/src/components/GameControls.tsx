import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useStrings } from '../i18n/LanguageProvider';
import { GameButton } from '../ui/GameButton';

type Props = {
  canUndo: boolean;
  onUndo: () => void;
  onRestart: () => void;
  restartLabel?: string;
  hint?: { label: string; disabled: boolean; onPress: () => void };
  shuffle?: { on: boolean; onToggle: () => void }; // 자유 대전: 캡슐 셔플 켜고 끄기 (누르면 새 판)
};

// 보드 아래 버튼 줄: (힌트) + 무르기 + (셔플) + 처음부터
export function GameControls({ canUndo, onUndo, onRestart, restartLabel, hint, shuffle }: Props) {
  const strings = useStrings();
  return (
    <View style={styles.row}>
      {hint && <GameButton label={hint.label} onPress={hint.onPress} disabled={hint.disabled} variant="white" size="sm" style={styles.button} />}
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
      <GameButton label={restartLabel ?? strings.game.restart} onPress={onRestart} variant="white" size="sm" style={styles.button} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignSelf: 'stretch' },
  // 글자 길이만큼 자리를 잡고 남는 폭을 나눠 가짐 (좁은 화면에서 긴 글자가 잘리지 않게)
  button: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', paddingHorizontal: 5 },
});
