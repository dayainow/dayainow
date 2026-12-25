import { MochiyPopOne_400Regular } from '@expo-google-fonts/mochiy-pop-one';
import { type FontSource, loadAsync } from 'expo-font';
import type { Language } from '../i18n';

// 언어에 따라 더 필요한 글꼴. 일본어 글꼴은 크기가 커서 일본어일 때만 불러옴
export const extraFonts = (language: Language): Record<string, FontSource> => (language === 'ja' ? { MochiyPopOne_400Regular } : {});

// 설정에서 언어를 바꿀 때: 글꼴을 먼저 불러온 뒤 언어를 바꿔야 글자가 시스템 글꼴로 남지 않음
export const loadLanguageFonts = (language: Language): Promise<void> => loadAsync(extraFonts(language)).catch(() => {});
