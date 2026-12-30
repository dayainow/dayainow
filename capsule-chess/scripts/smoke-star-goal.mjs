// node --import ./scripts/register-ts.mjs scripts/smoke-star-goal.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// 1단계에서 같은 수순으로 7수·13수 경계에 메이트하거나, 두 경계를 모두 넘겨 14수째 이긴다.
const line = [[18, 13], [17, 12], [13, 9], [23, 8], [22, 18], [8, 13], [13, 8],
  [19, 14], [21, 10], [10, 17], [20, 21], [8, 7], [24, 19], [7, 6]];
const finish = { 7: [13, 3], 13: [7, 6], 14: [7, 6] };

async function check(language, winAt = 0) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { press, see, tap } = puzzlePage(page);
  const shot = async (name, delay = 450) => {
    await wait(delay);
    await page.screenshot({ path: `${out}/star-goal-${name}-${language}.png` });
  };
  const ready = () => page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')]
    .some(el => el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'),
  { timeout: 12000 }, s.campaign.hint);
  const goal = async (used, stars, remaining) => {
    await see(s.battle.movesUsed(used));
    const label = s.battle.goalHint(stars, remaining);
    const text = s.battle.goal(stars, remaining);
    await page.waitForFunction((label, text) => [...document.querySelectorAll('[aria-label]')].some(el => {
      if (el.getAttribute('aria-label') !== label || !el.innerText.includes(text)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth &&
        r.bottom <= innerHeight && el.scrollWidth <= el.clientWidth + 1;
    }), { timeout: 12000 }, label, text);
  };
  const play = async ([from, to]) => {
    await ready();
    await tap(from);
    await tap(to);
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));

  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(language => {
      Math.random = () => 0.01;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, campaign: {}, pieceSkin: 'fox' }));
    }, language);
    await page.goto(base + '/campaign/1?firstBattle=1', { timeout: 60000 });
    await page.waitForFunction(text => document.body.innerText.includes(text), { timeout: 60000 }, s.campaign.hint);
    await goal(0, 3, 7);
    if (!winAt || winAt === 14) {
      const before = await read();
      await shot('start');
      await play(line[0]);
      await goal(1, 3, 6);
      await press(s.campaign.hint);
      await goal(1, 2, 12);
      await shot('hint');
      await press(s.game.undo);
      await goal(0, 2, 13);
      await press(s.game.restart);
      await goal(0, 3, 7);
      assert.deepEqual(await read(), before);
      console.log('PASS', language, 'first move → hint → undo → restart');
    }
    if (winAt) {
      for (let used = 1; used < winAt; used++) {
        await play(line[used - 1]);
        if (used < 7) await goal(used, 3, 7 - used);
        else if (used < 13) await goal(used, 2, 13 - used);
        else await goal(used, 1, null);
        if (winAt === 14 && [6, 7, 12, 13].includes(used)) {
          await ready();
          await shot('move-' + used);
        }
      }
      await play(finish[winAt]);
      await see(s.battle.movesUsed(winAt));
      // 결과 창이 뜨기 전, 마지막 수에 이미 맞은 별을 다음 목표로 낮춰 보여 주면 안 된다.
      const hints = [s.battle.goalHint(1, null)];
      for (const stars of [2, 3]) {
        for (let n = 1; n <= 13; n++) hints.push(s.battle.goalHint(stars, n));
      }
      const earned = { 7: 3, 13: 2, 14: 1 }[winAt];
      assert.ok(await page.evaluate((labels, title, stars) => !document.body.innerText.includes(title) &&
        ![...document.querySelectorAll('[aria-label]')].some(el => labels.includes(el.getAttribute('aria-label'))) &&
        document.body.innerText.split('\n').some(line => line.trim() === stars),
      hints, s.stickers.collected, '★'.repeat(earned)));
      if (winAt === 7) await shot('mate-7', 300);
      await see(s.stickers.collected);
      await see('★'.repeat(earned) + '☆'.repeat(3 - earned));
      assert.equal((await read()).campaign[1], earned);
      await shot('win-' + winAt, 1550);
      console.log('PASS', language, 'mate in', winAt, '→', '★'.repeat(earned));
    }
    assert.deepEqual(errors, []);
  } catch (error) {
    await shot('fail');
    console.error(language, winAt, errors, (await page.evaluate(() => document.body.innerText)).slice(-600));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of languages) await check(language, language === 'ko' ? 14 : 0);
  if (languages.includes('ko')) {
    await check('ko', 7);
    await check('ko', 13);
  }
} finally {
  await browser.close();
}
