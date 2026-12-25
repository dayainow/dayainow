import type { Language } from '../i18n';

// 한국어는 주아, 일본어는 모치이 팝 원, 그 밖의 언어는 Fredoka (모두 OFL 무료 글꼴). 파일은 app/_layout.tsx에서 불러옴
export const bodyFont = (language: Language) =>
  language === 'ko' ? 'Jua_400Regular' : language === 'ja' ? 'MochiyPopOne_400Regular' : 'Fredoka_600SemiBold';

export const fonts = {
  // 숫자·영문 강조 (전력 수치, VS)
  number: 'Fredoka_700Bold',
};
