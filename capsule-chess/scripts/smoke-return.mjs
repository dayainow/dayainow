// node --import ./scripts/register-ts.mjs scripts/smoke-return.mjs http://localhost:8082
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8082').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const errors = [];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function createPage(language, streak = 0) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.setViewport({ width: 320, height: 568 });
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument((language, streak) => {
    if (!localStorage.getItem('progress:v1')) {
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true,
        daily: { streak, bestStreak: streak, lastSolved: streak ? '2026-09-30' : null, records: {} },
        achievements: streak >= 3 ? { streak_3: '2026-09-27' } : {},
      }));
    }
    // 레드는 항상 첫 번째 합법 수를 선택하고 오늘의 퍼즐은 #1이 된다.
    Math.random = () => 0.01;
    const Original = Date;
    window.Date = class extends Original {
      constructor(...args) { super(...(args.length ? args : [2026, 9, 1, 12])); }
    };
  }, language, streak);
  return { context, page, ...puzzlePage(page) };
}

async function weekly(language) {
  const s = dictionaries[language];
  const { context, page, tap, click, see } = await createPage(language, 6);
  await page.goto(base + '/');
  await see(s.themes.names.aurora);
  await wait(400);
  const captionBottom = await page.evaluate(name => {
    const caption = [...document.querySelectorAll('div')].reverse().find(el => el.textContent.includes(name));
    return caption.getBoundingClientRect().bottom;
  }, s.themes.names.aurora);
  assert.ok(captionBottom <= 568, language + ' reward below fold: ' + captionBottom);
  await page.screenshot({ path: out + '/home-' + language + '.png' });
  await page.goto(base + '/daily');
  await see(s.daily.movesLeft(2));
  await tap(0); await tap(2);
  await see(s.daily.movesLeft(1));
  await tap(21); await tap(6);
  await see(s.themes.unlockedToast(s.themes.names.aurora));
  await wait(500);
  await page.screenshot({ path: out + '/reward-' + language + '.png' });
  await click(s.themes.use);
  await see(s.themes.inUse);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('settings:v1')).boardTheme), 'aurora');
  await page.reload();
  await see(s.daily.alreadySolved);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')).daily.streak), 7);
  await context.close();
  console.log('PASS', language, '7-day unlock and equip');
}

async function replay() {
  const { context, page, tap, click, see } = await createPage('ko');
  const s = dictionaries.ko;
  await page.goto(base + '/campaign/1?firstBattle=1');
  const ready = () => page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(
    el => el.textContent === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 6000 }, s.campaign.hint);
  // 나이트 왕복으로 같은 배치가 세 번 나온 후, 복기에서 세 번째 내 수로 돌아간다.
  for (let i = 0; i < 9; i++) {
    await ready();
    await tap(i % 2 ? 12 : 21);
    await tap(i % 2 ? 21 : 12);
    await wait(750);
  }
  await see(s.endings.repetition);
  await see(s.review.open);
  await click(s.review.open);
  await see(s.review.retryHere);
  await wait(450);
  await page.screenshot({ path: out + '/turning-point.png' });
  await click(s.review.retryHere);
  await page.waitForSelector('[aria-label="' + s.campaign.hintPiece + '"]');
  await see(s.battle.goal(2, 11));
  await wait(450);
  await page.screenshot({ path: out + '/replay.png' });
  await tap(16); await tap(10);
  await ready();
  await see(s.battle.movesUsed(3));
  const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
  if (sample) {
    assert.equal(sample.starts, 2);
    assert.equal(sample.finishes, 1);
    assert.equal(sample.reviewRetries, 1);
    assert.equal(sample.wins, 0);
  }
  // 목표 수 이내에 이겨도 복기 도움을 받았으므로 별 두 개만 기록해야 한다.
  for (const [from, to] of [[10, 6], [17, 12], [21, 10]]) {
    await ready();
    await tap(from); await tap(to);
    await wait(750);
  }
  await see(s.campaign.helpCapped);
  await see(s.rivalry.practice);
  // 무승부를 복기해 이긴 경우에는 설욕전을 권하지 않는다.
  await see(s.campaign.retryStars);
  assert.ok(!await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
    .some(el => el.getAttribute('aria-label') === label), s.rivalry.revenge));
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')).rivals[1]),
    { wins: 0, losses: 0, draws: 1, streak: 0, last: 'draw', shuffle: false });
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')).campaign[1]), 2);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')).skinFirstWins), {});
  await click(s.review.open);
  await see(s.review.title);
  await wait(600);
  assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(s.review.retryHere));
  await page.goto(base + '/practice/1?fromStage=1');
  await see(s.daily.movesLeft(1));
  await tap(23); await tap(13);
  await see(s.practice.solved);
  await click(s.campaign.backToBattle);
  await page.waitForFunction(() => location.pathname.endsWith('/campaign/1'));
  await page.goto(base + '/settings');
  await see(s.settings.language);
  if (sample) {
    await see('"practiceReturns": 1');
    await see('"wins": 1');
  } else {
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('Playtest'));
  }
  await context.close();
  console.log('PASS review → rewind → play, practice → battle', sample ? 'with measurement' : 'without measurement');
}

try {
  await replay();
  if (!process.argv.includes('--replay-only')) {
    for (const language of Object.keys(dictionaries)) await weekly(language);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
