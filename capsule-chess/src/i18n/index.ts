import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { ja } from './ja';
import { ko } from './ko';
import { pt } from './pt';

export type { Strings } from './ko';

// 지원 언어. 없는 언어는 모두 영어 (포르투갈어는 브라질 표현)
export const dictionaries = { ko, en, ja, es, pt, de, fr };
export type Language = keyof typeof dictionaries;
export type LanguagePreference = Language | 'system';

// 설정 화면의 언어 이름: 각 언어가 스스로를 부르는 이름
export const LANGUAGE_NAMES: Record<Language, string> = {
  ko: '한국어',
  en: 'English',
  ja: '日本語',
  es: 'Español',
  pt: 'Português',
  de: 'Deutsch',
  fr: 'Français',
};

export const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(dictionaries, value);

export const isLanguagePreference = (value: unknown): value is LanguagePreference =>
  value === 'system' || isLanguage(value);

export const resolveLanguage = (preference: LanguagePreference, deviceLanguage?: string | null): Language =>
  preference === 'system' ? (isLanguage(deviceLanguage) ? deviceLanguage : 'en') : preference;

// A shared game link can select a language for this visit without changing saved settings.
export function languageForVisit(saved: LanguagePreference, search: string): LanguagePreference {
  const requested = new URLSearchParams(search).get('lang');
  return isLanguage(requested) ? requested : saved;
}
