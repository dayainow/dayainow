// 웹에서 모든 화면과 언어 설정을 열어 보고 오류를 모으는 점검 스크립트 (한국어·영어·일본어·스페인어·포르투갈어·독일어·프랑스어)
// 사용: 서버를 켠 상태에서  node scripts/smoke-web.mjs [주소=http://localhost:8081/dayainow] [언어 하나만]
// 화면 사진은 .claude/smoke/ 에 저장 (git에 올라가지 않음)
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findBrowser } from './lib/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.argv[2] ?? 'http://localhost:8081/dayainow').replace(/\/$/, '');
const OUT = join(ROOT, '.claude', 'smoke');
const VIEWPORT = { width: 390, height: 844, deviceScaleFactor: 2 };

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

const PROGRESS = {
  onboarded: true,
  tutorial: { king: true },
  campaign: { 1: 3, 2: 2 },
  daily: { streak: 0, bestStreak: 0, lastSolved: null, records: {} },
};

const TEXT = {
  ko: { tapCapsule: '캡슐을 톡 눌러 봐요', firstBattle: '첫 배틀 시작! ▶', skipOpening: '홈 둘러보기', tryOneMove: '1수 퍼즐부터 연습하기 ›', openRules: '규칙 보기', piecesTab: '기물 움직임', start: '배틀 시작!', continue: '계속하기', settings: '설정', language: '언어', system: '기기 설정', rankStart: '랭크전 시작! ▶', resign: '🏳️ 기권', resignConfirm: '한 번 더 누르면 기권', review: '🔍 복기' },
  en: { tapCapsule: 'Tap the capsule', firstBattle: 'Start first battle ▶', skipOpening: 'Explore the home screen', tryOneMove: 'Try a mate-in-one puzzle ›', openRules: 'Show rules', piecesTab: 'How pieces move', start: 'Battle start!', continue: 'Continue', settings: 'Settings', language: 'Language', system: 'Device default', rankStart: 'Start ranked battle ▶', resign: '🏳️ Resign', resignConfirm: 'Tap again to resign', review: '🔍 Review' },
  ja: { tapCapsule: 'カプセルをタップ', firstBattle: 'はじめてのバトル ▶', skipOpening: 'ホームを見る', tryOneMove: '1手詰めから練習 ›', openRules: 'ルールを見る', piecesTab: '駒の動き', start: 'バトル開始!', continue: 'つづける', settings: '設定', language: '言語', system: '端末の設定', rankStart: 'ランク戦スタート! ▶', resign: '🏳️ 投了', resignConfirm: 'もう一度押すと投了', review: '🔍 振り返り' },
  es: { tapCapsule: 'Toca la cápsula', firstBattle: 'Primera batalla ▶', skipOpening: 'Explorar el inicio', tryOneMove: 'Prueba un puzzle de mate en 1 ›', openRules: 'Ver reglas', piecesTab: 'Cómo se mueven', start: '¡A la batalla!', continue: 'Continuar', settings: 'Ajustes', language: 'Idioma', system: 'Idioma del dispositivo', rankStart: '¡Batalla clasificatoria! ▶', resign: '🏳️ Rendirse', resignConfirm: 'Toca otra vez para rendirte', review: '🔍 Repaso' },
  pt: { tapCapsule: 'Toque na cápsula', firstBattle: 'Primeira batalha ▶', skipOpening: 'Explorar a tela inicial', tryOneMove: 'Tente um puzzle de mate em 1 ›', openRules: 'Ver regras', piecesTab: 'Como as peças andam', start: 'Começar batalha!', continue: 'Continuar', settings: 'Configurações', language: 'Idioma', system: 'Idioma do aparelho', rankStart: 'Partida ranqueada! ▶', resign: '🏳️ Desistir', resignConfirm: 'Toque de novo para desistir', review: '🔍 Revisão' },
  de: { tapCapsule: 'Tippe auf die Kapsel', firstBattle: 'Erster Kampf ▶', skipOpening: 'Startseite ansehen', tryOneMove: 'Probier ein Matt-in-1-Rätsel ›', openRules: 'Regeln anzeigen', piecesTab: 'So ziehen die Figuren', start: 'Kampf starten!', continue: 'Weiter', settings: 'Einstellungen', language: 'Sprache', system: 'Gerätesprache', rankStart: 'Ranglisten-Kampf! ▶', resign: '🏳️ Aufgeben', resignConfirm: 'Nochmal tippen zum Aufgeben', review: '🔍 Analyse' },
  fr: { tapCapsule: 'Touche la capsule', firstBattle: 'Premier combat ▶', skipOpening: 'Découvrir l’accueil', tryOneMove: 'Essaie un puzzle de mat en 1 ›', openRules: 'Voir les règles', piecesTab: 'Déplacements', start: 'Au combat\u00a0!', continue: 'Continuer', settings: 'Réglages', language: 'Langue', system: 'Langue de l’appareil', rankStart: 'Combat classé\u00a0! ▶', resign: '🏳️ Abandonner', resignConfirm: 'Touche encore pour abandonner', review: '🔍 Analyse' },
};

const ROUTES = ['/', '/daily', '/campaign', '/campaign/1', '/play', '/learn', '/learn/knight', '/settings', '/achievements', '/practice', '/practice/1', '/themes', '/skins', '/ranked'];
const DEMO_TEXT = {
  ko: { heading: '전체 게임은 앱에서', back: '게임으로 돌아가기' },
  en: { heading: 'Full game in the app', back: 'Return to the game' },
  ja: { heading: '完全版はアプリで', back: 'ゲームに戻る' },
  es: { heading: 'Juego completo en la app', back: 'Volver al juego' },
  pt: { heading: 'Jogo completo no app', back: 'Voltar ao jogo' },
  de: { heading: 'Vollversion in der App', back: 'Zurück zum Spiel' },
  fr: { heading: 'Jeu complet dans l’appli', back: 'Retour au jeu' },
};

const clickText = async (page, text) => {
  const done = await page.evaluate(label => {
    const el = [...document.querySelectorAll('div[tabindex="0"], [role="button"], [role="radio"]')].reverse().find(d => d.innerText?.trim() === label);
    el?.click();
    return !!el;
  }, text);
  if (!done) throw new Error(`"${text}" 버튼을 찾지 못함`);
};

// 보드 칸 중심을 실제 마우스로 탭
const tapSquare = async (page, r, c) => {
  const point = await page.evaluate(
    (row, col) => {
      const board = [...document.querySelectorAll('div')].find(
        d => getComputedStyle(d).borderTopWidth === '4px' && d.querySelectorAll('div[tabindex="0"]').length === 25
      );
      const rect = board.querySelectorAll('div[tabindex="0"]')[row * 5 + col].getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    },
    r,
    c
  );
  await page.mouse.click(point.x, point.y);
};

const clickLabel = async (page, label, index = 0) => {
  const els = await page.$$(`[aria-label="${label}"]`);
  if (!els[index]) throw new Error(`"${label}" 버튼을 찾지 못함`);
  await els[index].click();
};

const run = async (browser, locale) => {
  const errors = [];
  const newPage = async progress => {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport(VIEWPORT);
    page.on('pageerror', error => errors.push(`${locale} ${page.url()} pageerror: ${error.message}`));
    page.on('console', msg => {
      if (msg.type() === 'error') errors.push(`${locale} ${page.url()} console: ${msg.text().slice(0, 300)}`);
    });
    await page.evaluateOnNewDocument(
      (lang, saved) => {
        Object.defineProperty(navigator, 'language', { get: () => lang });
        Object.defineProperty(navigator, 'languages', { get: () => [lang] });
        if (saved) localStorage.setItem('progress:v1', JSON.stringify(saved));
      },
      locale,
      progress
    );
    return { context, page };
  };
  const shot = (page, name) => page.screenshot({ path: join(OUT, `${locale}-${name}.png`) });
  const t = TEXT[locale];

  // 첫 캡슐 한 번 탭 → 첫 배틀의 보드에서 바로 조작
  {
    const { context, page } = await newPage(null);
    await page.goto(BASE + '/', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(1200);
    await shot(page, 'opening-closed');
    await clickLabel(page, t.tapCapsule);
    await wait(1600);
    await shot(page, 'opening-open');
    await clickText(page, t.firstBattle);
    await wait(1500);
    if (!new URL(page.url()).pathname.endsWith('/campaign/1')) errors.push(`${locale} 첫 배틀로 가지 않음: ${page.url()}`);
    await shot(page, 'opening-first-battle');
    await tapSquare(page, 3, 2);
    await tapSquare(page, 2, 2);
    await page.waitForFunction(() => {
      const board = [...document.querySelectorAll('div')].find(
        d => getComputedStyle(d).borderTopWidth === '4px' && d.querySelectorAll('div[tabindex="0"]').length === 25
      );
      return [...(board?.querySelectorAll('div[tabindex="0"]')[12]?.querySelectorAll('img') ?? [])].some(img => img.src.includes('/wP.'));
    });
    await context.close();
  }

  // 캡슐을 건너뛴 다음, 오늘의 퍼즐에서 1수 연습을 열 수 있다.
  {
    const { context, page } = await newPage(null);
    await page.goto(BASE + '/', { waitUntil: 'networkidle0', timeout: 120_000 });
    await clickText(page, t.skipOpening);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('progress:v1'))?.onboarded === true);
    await page.goto(BASE + '/daily', { waitUntil: 'networkidle0', timeout: 120_000 });
    await clickText(page, t.tryOneMove);
    await page.waitForFunction(() => location.pathname.endsWith('/practice/1'));
    await context.close();
  }

  // 2) 모든 화면 열기
  for (const route of ROUTES) {
    const { context, page } = await newPage(PROGRESS);
    await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(900);
    await shot(page, `route${route.replace(/\//g, '_') || '_home'}`);
    await context.close();
  }

  // 웹 체험판에 없는 단계·퍼즐은 직접 주소로 열어도 앱 안내만 표시된다. (EXPO_PUBLIC_FULL_GAME 없이 켠 서버에서 점검)
  {
    const { context, page } = await newPage({
      ...PROGRESS,
      campaign: Object.fromEntries([1, 2, 3, 4, 5].map(id => [id, 3])),
      practice: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, { attempts: 1, hints: 0 }])),
    });
    const demo = DEMO_TEXT[locale];
    await page.goto(BASE + '/practice/10', { waitUntil: 'networkidle0', timeout: 120_000 });
    await page.waitForFunction(() => !!document.querySelector('img[src*="/pieces/"]'));
    for (const [route, backTo] of [['/campaign/6', '/campaign'], ['/practice/11', '/practice']]) {
      await page.goto(BASE + route, { waitUntil: 'networkidle0', timeout: 120_000 });
      await page.waitForFunction(label => document.body.innerText.includes(label), {}, demo.heading);
      if (await page.$('img[src*="/pieces/"]')) errors.push(`${locale} 체험판에 없는 콘텐츠가 표시됨: ${route}`);
      await clickText(page, demo.back);
      await page.waitForFunction(path => location.pathname.endsWith(path), {}, backTo);
    }
    await context.close();
  }

  // 설정에서 고른 언어는 재실행 후에도 유지되고, 기기 설정으로 돌아갈 수 있다.
  {
    const { context, page } = await newPage(PROGRESS);
    const other = locale === 'ko' ? 'en' : 'ko';
    const waitForLanguage = code => page.waitForFunction(
      (lang, label) => document.documentElement.lang === lang && document.body.innerText.split('\n').includes(label),
      {},
      code,
      TEXT[code].language
    );
    await page.goto(BASE + '/settings', { waitUntil: 'networkidle0', timeout: 120_000 });
    await waitForLanguage(locale);
    await clickText(page, other === 'ko' ? '한국어' : 'English');
    await waitForLanguage(other);
    await shot(page, 'settings-language-switched');
    await page.reload({ waitUntil: 'networkidle0' });
    await waitForLanguage(other);
    await clickText(page, TEXT[other].system);
    await waitForLanguage(locale);
    await page.goto(BASE + '/', { waitUntil: 'networkidle0', timeout: 120_000 });
    await clickLabel(page, t.settings);
    await waitForLanguage(locale);
    await context.close();
  }

  // 3) 홈의 규칙 버튼 → 기본 규칙 / 기물 움직임
  {
    const { context, page } = await newPage(PROGRESS);
    await page.goto(BASE + '/', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(900);
    await clickLabel(page, t.openRules);
    await wait(900);
    await shot(page, 'rules-basics');
    await clickText(page, t.piecesTab);
    await wait(500);
    await shot(page, 'rules-pieces');
    // 시트 안 스크롤을 끝까지 내려 폰·나이트 카드와 배우기 버튼 확인
    await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height * 0.7);
    await page.mouse.wheel({ deltaY: 3000 });
    await wait(400);
    await shot(page, 'rules-pieces-bottom');
    await context.close();
  }

  // 4) 게임 화면 헤더의 ? 버튼, 그리고 한 수 두기
  {
    const { context, page } = await newPage(PROGRESS);
    await page.goto(BASE + '/campaign/1', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(900);
    await clickLabel(page, t.openRules);
    await wait(900);
    await shot(page, 'rules-from-game');
    await context.close();
  }

  // 5) 단계 배틀: VS 화면 → 배틀 시작 → 한 수 두고 AI 응수
  {
    const { context, page } = await newPage(PROGRESS);
    await page.goto(BASE + '/campaign/3', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(1500);
    await shot(page, 'battle-intro');
    await clickText(page, t.start);
    await wait(700);
    await tapSquare(page, 3, 2);
    await wait(250);
    await shot(page, 'battle-select');
    await tapSquare(page, 2, 2);
    await wait(2200);
    await shot(page, 'battle-reply');
    await context.close();
  }
  // 7) 처음 하는 사람의 첫 배틀: 손가락 가이드 (폰 고르기 → 옮기기 → 잡기)
  {
    const { context, page } = await newPage({ ...PROGRESS, tutorial: {}, campaign: {} });
    await page.goto(BASE + '/campaign/1', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(1500);
    await clickText(page, t.start);
    await wait(900);
    await shot(page, 'guide-1-piece');
    await tapSquare(page, 3, 2);
    await wait(500);
    await shot(page, 'guide-2-target');
    await tapSquare(page, 2, 2);
    await wait(2600);
    await shot(page, 'guide-3-capture');
    await context.close();
  }

  // 8) 캡슐 랭크: 시작 → 한 수 → 기권(두 번) → 결과 → 복기 (캡슐 1을 깬 기록)
  {
    const unlocked = { ...PROGRESS, campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 } };
    const { context, page } = await newPage(unlocked);
    await page.goto(BASE + '/ranked', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(1200);
    await shot(page, 'ranked-lobby');
    await clickText(page, t.rankStart);
    await wait(900);
    await tapSquare(page, 3, 2);
    await wait(250);
    await tapSquare(page, 2, 2);
    await wait(2400);
    await shot(page, 'ranked-battle');
    await clickText(page, t.resign);
    await wait(300);
    await clickText(page, t.resignConfirm);
    await wait(1500);
    await shot(page, 'ranked-result');
    await clickText(page, t.review);
    await wait(1800);
    await shot(page, 'ranked-review');
    await context.close();
  }

  // 6) 폰 레슨: 끝 줄에 닿아 퀸으로 진화
  {
    const { context, page } = await newPage(PROGRESS);
    await page.goto(BASE + '/learn/pawn', { waitUntil: 'networkidle0', timeout: 120_000 });
    await wait(900);
    for (const [fr, fc, tr, tc] of [[3, 1, 2, 1], [2, 1, 1, 2], [1, 2, 0, 2]]) {
      await tapSquare(page, fr, fc);
      await wait(200);
      await tapSquare(page, tr, tc);
      await wait(600);
    }
    await wait(400);
    await shot(page, 'evolution-flicker');
    await wait(1800);
    await shot(page, 'evolution');
    // 연출을 닫으면 업적 알림(첫 진화)이 내려옴
    await clickText(page, t.continue);
    await wait(900);
    await shot(page, 'achievement-toast');
    await context.close();
  }
  return errors;
};

const main = async () => {
  mkdirSync(OUT, { recursive: true });
  const all = [];
  // 한 언어만 볼 때:  node scripts/smoke-web.mjs http://localhost:8081/dayainow de
  for (const locale of process.argv[3] ? [process.argv[3]] : Object.keys(TEXT)) {
    const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true, args: [`--lang=${locale}`, '--hide-scrollbars'] });
    try {
      all.push(...(await run(browser, locale)));
    } finally {
      await browser.close();
    }
  }
  if (all.length) {
    console.log(`오류 ${all.length}개:\n${all.join('\n')}`);
    process.exit(1);
  }
  console.log('오류 없음 ✓');
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
