import { getLocales } from 'expo-localization';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { ja } from './ja';
import { ko, Strings } from './ko';
import { pt } from './pt';

// 기기 언어에 맞는 사전. 없는 언어는 모두 영어 (포르투갈어는 브라질 표현)
const DICTIONARIES: Record<string, Strings> = { ko, ja, en, es, pt, de, fr };
export const SUPPORTED_LANGUAGES = Object.keys(DICTIONARIES);

const languageCode = getLocales()[0]?.languageCode ?? 'en';
export const language = languageCode in DICTIONARIES ? languageCode : 'en';

export const isKorean = language === 'ko';
export const isJapanese = language === 'ja';

export const strings: Strings = DICTIONARIES[language];
