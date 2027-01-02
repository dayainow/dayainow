import { Fredoka_600SemiBold, Fredoka_700Bold } from '@expo-google-fonts/fredoka';
import { Jua_400Regular } from '@expo-google-fonts/jua';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { Platform, Pressable } from 'react-native';
import { Text } from '../src/ui/Text';
import { track } from '../src/analytics';
import type { PieceSkin } from '../src/campaign/skins';
import { SkinContext } from '../src/ui/PieceImage';
import { PLAYTEST, beginPlaytest } from '../src/playtest';
import { AchievementToast } from '../src/components/AchievementToast';
import { RulesButton } from '../src/components/RulesButton';
import { initFeedback } from '../src/feedback/feedback';
import { LanguageProvider, useLanguage, useStrings } from '../src/i18n/LanguageProvider';
import { RulesProvider } from '../src/rules/RulesProvider';
import { backfillAchievements, loadProgress } from '../src/storage/progress';
import { palette } from '../src/theme';
import { bodyFont } from '../src/ui/fonts';
import { extraFonts } from '../src/ui/languageFonts';

// 글꼴을 다 불러올 때까지 시작 화면을 유지 (글꼴이 바뀌며 깜빡이지 않게)
SplashScreen.preventAutoHideAsync().catch(() => {});

const FONTS = { Jua_400Regular, Fredoka_600SemiBold, Fredoka_700Bold };

export default function RootLayout() {
  return (
    <LanguageProvider>
      <GameLayout />
    </LanguageProvider>
  );
}

function GameLayout() {
  const { language } = useLanguage();
  // 시작할 때의 언어에 필요한 글꼴까지 불러옴. 설정에서 언어를 바꿀 때는 LanguageProvider가 먼저 불러옴
  const [fontsLoaded, fontError] = useFonts({ ...FONTS, ...extraFonts(language) });
  const [skin, setSkin] = useState<PieceSkin | null>(null);
  const ready = skin !== null && (fontsLoaded || !!fontError);

  useEffect(() => {
    const stop = PLAYTEST ? beginPlaytest() : undefined;
    initFeedback();
    backfillAchievements();
    loadProgress().then(progress => {
      setSkin(progress.pieceSkin);
      track('app_open', { first_open: !progress.onboarded });
    });
    return stop;
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = language;
  }, [language]);

  if (!ready) return null;

  return (
    <SkinContext.Provider value={{ skin, setSkin }}>
      <GameStack />
    </SkinContext.Provider>
  );
}

function GameStack() {
  const { language } = useLanguage();
  const strings = useStrings();
  return (
    <RulesProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={({ navigation }) => ({
          headerStyle: { backgroundColor: palette.bg },
          headerTintColor: palette.ink,
          headerTitleStyle: { fontFamily: bodyFont(language), fontSize: 20 },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: palette.bg },
          // 어느 화면에서든 규칙을 바로 볼 수 있게
          headerRight: () => <RulesButton source="header" />,
          // A direct web link has no parent screen in the stack.
          headerLeft: Platform.OS === 'web' && !navigation.canGoBack() ? () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={strings.daily.home}
              onPress={() => router.replace('/')}
              hitSlop={5}
              style={{ marginLeft: 12, marginRight: 8, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16,
                backgroundColor: palette.mintLight, borderWidth: 2, borderColor: palette.ink }}
            >
              <Text style={{ fontSize: 14, color: palette.ink }}>{strings.daily.home}</Text>
            </Pressable>
          ) : undefined,
        })}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="learn/index" options={{ title: strings.screens.learn }} />
        <Stack.Screen name="learn/[lesson]" options={{ title: '' }} />
        <Stack.Screen name="daily" options={{ title: strings.screens.daily }} />
        <Stack.Screen name="campaign/index" options={{ title: strings.league.title }} />
        <Stack.Screen name="campaign/[stage]" options={{ title: '' }} />
        <Stack.Screen name="play" options={{ title: strings.screens.freePlay }} />
        <Stack.Screen name="ranked" options={{ title: strings.ranked.title }} />
        <Stack.Screen name="settings" options={{ title: strings.screens.settings }} />
        <Stack.Screen name="achievements" options={{ title: strings.achievements.title }} />
        <Stack.Screen name="practice/index" options={{ title: strings.practice.title }} />
        <Stack.Screen name="practice/trio" options={{ title: strings.practice.trio }} />
        <Stack.Screen name="highlights" options={{ title: strings.review.myPuzzles }} />
        <Stack.Screen name="themes" options={{ title: strings.themes.title }} />
        <Stack.Screen name="skins" options={{ title: strings.skins.title }} />
        <Stack.Screen name="skin-trial" options={{ title: strings.skins.trial }} />
        <Stack.Screen name="practice/[id]" options={{ title: '' }} />
      </Stack>
      <AchievementToast />
    </RulesProvider>
  );
}
