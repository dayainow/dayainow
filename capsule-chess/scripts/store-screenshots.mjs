// 스토어용 휴대폰 스크린샷(1080x2160, 1:2 — Google Play 허용 최대 비율)을 7개 언어로 자동 촬영
// 앱(유료, 전체 게임)과 같은 화면이 나오도록 개발 서버를 EXPO_PUBLIC_FULL_GAME=1 로 켜야 한다. 없으면 웹 체험판 화면이 찍힌다
// 사용: 개발 서버(npm run web)를 켠 상태에서  node scripts/store-screenshots.mjs [주소=http://localhost:8081] [언어 하나만] [play|iphone]
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findBrowser } from './lib/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
// 요즘 안드로이드에서 흔한 폭 412. 360에서는 글자가 두 줄로 바뀌는 곳이 있고 홈 아래 메뉴가 화면 밖으로 밀림
const DEVICES = {
  play: { viewport: { width: 412, height: 824, deviceScaleFactor: 1080 / 412 }, dir: ['screenshots'] },
  // App Store: iPhone 6.9형 1320×2868. 원본은 git에 넣지 않고 제목을 붙인 이미지만 넣음
  iphone: { viewport: { width: 440, height: 956, deviceScaleFactor: 3 }, dir: ['app-store', 'raw', 'iphone'] },
};
const DEVICE = DEVICES[process.argv[4] ?? 'play'];
if (!DEVICE) throw new Error(`기기는 ${Object.keys(DEVICES).join(' · ')} 중 하나`);
const outDir = locale => join(ROOT, 'assets', 'store', ...DEVICE.dir, locale);
const LOCALES = process.argv[3] ? [process.argv[3]] : ['ko', 'en', 'ja', 'es', 'pt', 'de', 'fr'];

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const pad = n => String(n).padStart(2, '0');
const dateKey = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// 스크린샷에 보일 진행 상태: 튜토리얼 완료, 앞쪽 단계 몇 개 클리어, 어제까지 연속 기록
const yesterday = new Date(Date.now() - 86_400_000);
const PROGRESS = {
  onboarded: true,
  tutorial: Object.fromEntries(['king', 'rook', 'bishop', 'queen', 'knight', 'pawn', 'escape', 'mate'].map(id => [id, true])),
  campaign: { 1: 3, 2: 3, 3: 3, 4: 2 },
  daily: { streak: 6, bestStreak: 6, lastSolved: dateKey(yesterday), records: {} },
};
const SETTINGS = { difficulty: 'normal', soundEnabled: true, hapticsEnabled: true };

// 보드 칸 중심 좌표를 찾아 실제 마우스로 탭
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

const move = async (page, [fromR, fromC, toR, toC]) => {
  await tapSquare(page, fromR, fromC);
  await wait(150);
  await tapSquare(page, toR, toC);
};

// 버튼 글자로 찾아 누르기 (VS 화면의 "배틀 시작!")
const TAP_CAPSULE = { ko: '캡슐을 톡 눌러 봐요', en: 'Tap the capsule', ja: 'カプセルをタップ', es: 'Toca la cápsula', pt: 'Toque na cápsula', de: 'Tippe auf die Kapsel', fr: 'Touche la capsule' };
const START = { ko: '배틀 시작!', en: 'Battle start!', ja: 'バトル開始!', es: '¡A la batalla!', pt: 'Começar batalha!', de: 'Kampf starten!', fr: 'Au combat !' };
const clickText = (page, label) =>
  page.evaluate(text => {
    const el = [...document.querySelectorAll('[role="button"]')].reverse().find(d => d.innerText?.trim() === text);
    el?.click();
  }, label);

// 보드에서 눈에 띄는 블루 기물 하나를 골라 갈 수 있는 칸을 보여 줌
const selectShowcasePiece = async page => {
  const square = await page.evaluate(() => {
    const board = [...document.querySelectorAll('div')].find(
      d => getComputedStyle(d).borderTopWidth === '4px' && d.querySelectorAll('div[tabindex="0"]').length === 25
    );
    const cells = [...board.querySelectorAll('div[tabindex="0"]')];
    for (const code of ['wQ', 'wR', 'wN', 'wB']) {
      const index = cells.findIndex(cell => cell.querySelector(`[aria-label="${code}"]`));
      if (index >= 0) return { r: Math.floor(index / 5), c: index % 5 };
    }
    return null;
  });
  if (square) await tapSquare(page, square.r, square.c);
};

const SCENES = [
  { name: '01-home', path: '/' },
  // 배틀: 한 수 두고 AI 응수 뒤 나이트 선택
  {
    name: '02-battle',
    path: '/campaign/4',
    setup: async (page, locale) => {
      await clickText(page, START[locale]);
      await wait(700);
      await move(page, [3, 2, 2, 2]);
      await wait(2200);
      await tapSquare(page, 4, 1);
    },
  },
  // 캡슐 마스터와의 VS 화면
  { name: '03-versus', path: '/campaign/5', settle: 1600 },
  // 오늘의 퍼즐: 블루 기물 하나를 골라 갈 수 있는 칸 표시
  { name: '04-daily', path: '/daily', setup: selectShowcasePiece },
  // 폰 레슨: 끝 줄에 닿아 퀸으로 진화
  {
    name: '05-evolution',
    path: '/learn/pawn',
    setup: async page => {
      for (const step of [[3, 1, 2, 1], [2, 1, 1, 2], [1, 2, 0, 2]]) {
        await move(page, step);
        await wait(600);
      }
    },
    settle: 5600, // 긴 대사(독일어)가 끝까지 나온 뒤
  },
  { name: '06-league', path: '/campaign' },
  // 첫 실행: 캡슐을 한 번 눌러 블루 팀이 튀어나온 순간 (진행 기록 없이)
  {
    name: '07-opening',
    path: '/',
    fresh: true,
    setup: async (page, locale) => {
      const [capsule] = await page.$$(`[aria-label="${TAP_CAPSULE[locale]}"]`);
      await capsule.click();
    },
    settle: 3600,
  },
];

const shoot = async (browser, locale, scene) => {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport(DEVICE.viewport);
  await page.evaluateOnNewDocument(
    (lang, progress, settings) => {
      Object.defineProperty(navigator, 'language', { get: () => lang });
      Object.defineProperty(navigator, 'languages', { get: () => [lang] });
      if (progress) localStorage.setItem('progress:v1', JSON.stringify(progress));
      localStorage.setItem('settings:v1', JSON.stringify(settings));
    },
    locale,
    scene.fresh ? null : PROGRESS,
    SETTINGS
  );
  await page.goto(BASE + scene.path, { waitUntil: 'networkidle0', timeout: 120_000 });
  await wait(1500);
  if (scene.setup) await scene.setup(page, locale);
  await wait(scene.settle ?? 700);
  // 창이 열리며 첫 버튼에 생긴 키보드 포커스 테두리가 사진에 찍히지 않게
  await page.evaluate(() => document.activeElement?.blur());
  const out = join(outDir(locale), `${scene.name}.png`);
  await page.screenshot({ path: out });
  await context.close();
  console.log(`✓ ${locale}/${scene.name}.png`);
};

const main = async () => {
  for (const locale of LOCALES) {
    mkdirSync(outDir(locale), { recursive: true });
    const browser = await puppeteer.launch({
      executablePath: findBrowser(),
      headless: true,
      args: [`--lang=${locale}`, '--hide-scrollbars'],
    });
    try {
      for (const scene of SCENES) await shoot(browser, locale, scene);
    } finally {
      await browser.close();
    }
  }
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
