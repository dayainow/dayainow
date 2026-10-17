import { de } from '../de';
import { en } from '../en';
import { es } from '../es';
import { fr } from '../fr';
import { ja } from '../ja';
import { ko } from '../ko';
import { pt } from '../pt';

const loadStringsFor = (languageCode: string | null) => {
  let strings;
  jest.isolateModules(() => {
    jest.doMock('expo-localization', () => ({ getLocales: () => [{ languageCode }] }));
    strings = require('../index').strings;
  });
  return strings;
};

// 모든 문구가 빈 문자열이 아닌지 (번역 누락 방지)
const collectStrings = (value: unknown): string[] =>
  typeof value === 'string' ? [value] : Object.values(value as object).flatMap(collectStrings);

// 다시 불러온 사전은 함수 인스턴스가 달라서, 문자열 전체와 함수 결과로 비교
const sameDictionary = (actual: any, expected: typeof ko) => {
  expect(JSON.stringify(actual)).toBe(JSON.stringify(expected));
  expect(actual.daily.title(7)).toBe(expected.daily.title(7));
};

const TRANSLATIONS = { en, ja, es, pt, de, fr };

describe('i18n', () => {
  it.each([
    ['ko', ko],
    ['ja', ja],
    ['es', es],
    ['pt', pt],
    ['de', de],
    ['fr', fr],
  ])('uses the matching dictionary for %s devices', (code, dictionary) => {
    sameDictionary(loadStringsFor(code), dictionary);
  });

  it.each(['en', 'it', 'ru', null])('falls back to English for %s', code => {
    sameDictionary(loadStringsFor(code), en);
  });

  it('has no empty strings in any language', () => {
    for (const dictionary of [ko, ...Object.values(TRANSLATIONS)]) {
      expect(collectStrings(dictionary).every(s => s.trim().length > 0)).toBe(true);
    }
  });

  // 한국어 원본에서 그대로 복사해 두고 번역을 잊은 곳이 없는지 (한글이 섞이면 안 됨)
  it('has no leftover Korean in the translated texts', () => {
    for (const dictionary of Object.values(TRANSLATIONS)) {
      expect(collectStrings(dictionary).filter(s => /[가-힣]/.test(s))).toEqual([]);
    }
  });

  it('keeps the same number of league opponents and lesson texts everywhere', () => {
    for (const dictionary of Object.values(TRANSLATIONS)) {
      expect(dictionary.league.opponents).toHaveLength(ko.league.opponents.length);
      expect(dictionary.league.capsuleNames).toHaveLength(ko.league.capsuleNames.length);
      expect(dictionary.rules.diffs).toHaveLength(ko.rules.diffs.length);
      expect(dictionary.opening.tapMore).toHaveLength(ko.opening.tapMore.length);
    }
  });

  // 실황 대사는 기물마다 성(性)이 달라 관사·색 형용사를 맞춰야 함
  describe('battle lines agree with the piece', () => {
    const line = (d: typeof ko, mover: 'K' | 'Q' | 'R' | 'B' | 'N' | 'P', captured: 'K' | 'Q' | 'R' | 'B' | 'N' | 'P') =>
      d.battle.capture(d.side.b, d.pieces[mover], d.side.w, d.pieces[captured], true);

    it('Spanish', () => {
      expect(line(es, 'R', 'N')).toBe('¡La Torre roja ataca! ¡Cae el Caballo azul! ¡Y jaque!');
      expect(es.battle.check(es.side.w, es.pieces.Q, es.side.b)).toBe('¡La Reina azul da jaque! ¡El Rey rojo está en peligro!');
      expect(es.battle.promote(es.side.b)).toContain('El Peón rojo');
    });

    it('Portuguese', () => {
      expect(line(pt, 'Q', 'P')).toBe('A Rainha vermelha ataca! O Peão azul caiu! E é xeque!');
      expect(pt.battle.moveYourTurn(pt.pieces.N)).toBe('O Cavalo vermelho se moveu. Sua vez!');
    });

    it('German', () => {
      expect(line(de, 'Q', 'R')).toBe('Die rote Dame greift an! Der blaue Turm ist geschlagen! Und Schach!');
      expect(de.battle.check(de.side.w, de.pieces.N, de.side.b)).toBe('Der blaue Springer bietet Schach! Der rote König ist in Gefahr!');
    });

    it('French', () => {
      expect(line(fr, 'R', 'Q')).toBe('La Tour rouge attaque ! La Dame bleue tombe ! Et échec !');
      expect(fr.battle.moveThinking(fr.pieces.B)).toBe('Le Fou bleu se déplace ! Les Rouges réfléchissent…');
      expect(fr.battle.pvpWin(fr.side.w)).toBe('Échec et mat ! Les Bleus gagnent !');
    });
  });

  it('uses singular and plural forms', () => {
    expect(es.daily.attempts(1)).toBe('1 intento');
    expect(es.daily.attempts(3)).toBe('3 intentos');
    expect(pt.daily.streak(1)).toBe('🔥 Sequência de 1 dia');
    expect(de.shareCard.beat('Roter Sturm', 1)).toBe('Roter Sturm in 1 Zug besiegt');
    expect(de.shareCard.beat('Roter Sturm', 7)).toBe('Roter Sturm in 7 Zügen besiegt');
    expect(fr.daily.streak(2)).toBe('🔥 Série de 2 jours');
  });
});
