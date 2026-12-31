// 전체판 로컬 번들에서 20단계까지 확인한다. 체험판은 --demo로 실행한다.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://127.0.0.1:8791/dayainow').replace(/\/$/, '');
const demo = process.argv.includes('--demo');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
  const { see, tap, press } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: out + '/rival-' + name + '-' + language + '.png' });
  const master = demo ? 5 : 20;
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, master) => {
      if (localStorage.getItem('progress:v1')) return;
      const campaign = Object.fromEntries(Array.from({ length: master }, (_, i) => [i + 1, 2]));
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign, pieceSkin: 'fox', skinFirstWins: { fox: 1 },
        rivals: {
          1: { wins: 1, draws: 0, losses: 0, last: 'win', streak: 1, shuffle: false },
          [master]: { wins: 1, draws: 0, losses: 1, last: 'lose', streak: 0, shuffle: false },
        },
      }));
    }, language, master);
    await page.goto(base + '/campaign/' + master);
    await see(s.rivalry.afterLoss[master - 1]);
    await see(s.league.opponents[master - 1]);
    await wait(3200); // 긴 번역도 대사와 출전 기물 타이핑이 끝난 뒤 캡처한다.
    await shot('master-' + master);
    const before = await read();
    await press(s.rivalry.revenge);
    await see(s.campaign.hint);
    await tap(15); await tap(10);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(await read(), before);
    await page.goto(base + '/campaign/1?entry=album');
    await see(s.rivalry.afterWin[0]);
    await wait(1100);
    await shot('sleepy');
    await tap(16); await tap(11);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(await read(), before);
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'master', master, 'revenge → first move, sleepy rematch → first move, save unchanged');
  } catch (error) {
    await shot('line-failure');
    console.error(language, errors, page.url(), await page.evaluate(() => document.body.innerText.slice(-450)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const langs = process.argv.slice(3).filter(arg => arg !== '--demo');
  for (const language of langs.length ? langs : Object.keys(dictionaries)) await check(language);
} finally {
  await browser.close();
}
