import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { track } from '../src/analytics';
import { isSkin } from '../src/campaign/skins';
import { TRIAL_BOARD } from '../src/campaign/skinTrial';
import { ChessBoard } from '../src/components/ChessBoard';
import { EvolutionOverlay } from '../src/components/EvolutionOverlay';
import { type Move, simulateMove } from '../src/engine/chessEngine';
import { useStrings } from '../src/i18n/LanguageProvider';
import { palette } from '../src/theme';
import { GameButton } from '../src/ui/GameButton';
import { SkinContext } from '../src/ui/PieceImage';
import { Text } from '../src/ui/Text';

// 체험용 스킨은 이 화면 안에서만 적용한다. 장착, 업적, 전적, 보상은 변경하지 않는다.
export default function SkinTrial() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const skin = isSkin(id) ? id : 'classic';
  const t = useStrings().skins;
  const [move, setMove] = useState<Move | null>(null);
  const board = useMemo(() => move ? simulateMove(TRIAL_BOARD, move) : TRIAL_BOARD, [move]);
  const [picked, setPicked] = useState(false);
  const [revealing, reveal] = useState(false);
  const [round, reset] = useState(0);

  useEffect(() => {
    if (!move) return;
    const timer = setTimeout(() => reveal(true), 760);
    return () => clearTimeout(timer);
  }, [move]);

  return (
    <SkinContext.Provider value={{ skin, setSkin: () => {} }}>
      <SafeAreaView edges={['bottom']} style={styles.page}>
        <View style={styles.panel}>
          <Text style={styles.title}>{t.names[skin]}</Text>
          <Text style={styles.prompt}>{t.prompt}</Text>
        </View>
        <ChessBoard key={round} board={board}
          sideToMove="w" interactive={!move} lastMove={move} checkedKing={move ? null : { r: 4, c: 3 }}
          pointer={move ? null : picked ? { r: 0, c: 3 } : { r: 1, c: 2 }}
          onSelect={square => setPicked(square?.r === 1 && square.c === 2)}
          onMove={next => { setMove(next); track('skin_trial', { skin }); }} />
        <View style={[styles.panel, styles.buttons]}>
          {move && <GameButton size="sm" variant="white" label={t.again}
            onPress={() => { setMove(null); setPicked(false); reset(n => n + 1); }} />}
          <GameButton label={t.back} onPress={() => router.canGoBack() ? router.back() :
            router.replace({ pathname: '/skins', params: { preview: skin } })} />
        </View>
        <EvolutionOverlay side={revealing ? 'w' : null} onClose={() => reveal(false)} />
      </SafeAreaView>
    </SkinContext.Provider>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', paddingVertical: 12 },
  panel: { width: '100%', maxWidth: 440, paddingHorizontal: 16, gap: 8 },
  buttons: { minHeight: 105, justifyContent: 'flex-end' },
  title: { fontSize: 24, textAlign: 'center' },
  prompt: { fontSize: 16, textAlign: 'center' },
});
