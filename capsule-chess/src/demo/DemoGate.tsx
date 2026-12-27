import { router, Stack } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { STAGES } from '../campaign/stages';
import { useStrings } from '../i18n/LanguageProvider';
import { PRACTICE_COUNT } from '../puzzles/practice';
import { palette } from '../theme';
import { GameButton } from '../ui/GameButton';
import { MascotFace } from '../ui/MascotFace';
import { Panel } from '../ui/Panel';
import { Text } from '../ui/Text';
import { DEMO_PUZZLES, DEMO_STAGES, FULL_GAME } from './edition';

// 웹 체험판에 없는 단계·퍼즐을 열면 게임 대신 앱 안내를 보여 줌
export function DemoGate({ children, backTo }: { children: React.ReactNode; backTo: '/campaign' | '/practice' }) {
  const strings = useStrings().demo;
  if (FULL_GAME) return <>{children}</>;
  return (
    <SafeAreaView edges={['bottom']} style={styles.container}>
      <Stack.Screen options={{ title: strings.title }} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Panel color={palette.mintLight} style={styles.offer}>
          <MascotFace mood="happy" size={90} />
          <Text style={styles.title}>{strings.title}</Text>
          <Text style={styles.body}>{strings.contents(STAGES.length - DEMO_STAGES, PRACTICE_COUNT - DEMO_PUZZLES)}</Text>
          <Text style={styles.body}>{strings.getApp}</Text>
        </Panel>
        <GameButton label={strings.keepPlaying} onPress={() => router.dismissTo(backTo)} variant="white" />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.bg },
  scroll: { flexGrow: 1, width: '100%', maxWidth: 420, alignSelf: 'center', justifyContent: 'center', padding: 20, gap: 12 },
  offer: { alignItems: 'center', padding: 18, gap: 8 },
  title: { fontSize: 24, textAlign: 'center' },
  body: { fontSize: 16, textAlign: 'center' },
});
