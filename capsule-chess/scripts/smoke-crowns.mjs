// node --import ./scripts/register-ts.mjs scripts/smoke-crowns.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const collection = { campaign: { 1: 3 }, shiny: { 1: true }, pieceSkin: 'fox', skinFirstWins: { fox: 1 } };

async function play(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press } = puzzlePage(page);
  const shot = name => page.screenshot({ path: out + '/crown-' + name + '-' + language + '.png' });
  const win = async streak => {
    await see(s.daily.hint);
    await wait(500);
    for (const [from, to] of [[16, 11], [11, 5], [5, 0]]) {
      await tap(from); await tap(to);
      await wait(800);
    }
    await press(s.evolution.continue);
    await see(s.rivalry.streak(streak));
    await wait(1500);
    const progress = await page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
    for (const [key, value] of Object.entries(collection)) assert.deepEqual(progress[key], value, key);
    const record = progress.rivals[1];
    assert.equal(record.streak, streak);
    assert.equal(record.crowned, streak >= 3 ? true : undefined);
  };

  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, collection) => {
      if (!localStorage.getItem('progress:v1')) {
        localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
        localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, ...collection,
          achievements: { first_win: '2026-01-01', first_evolution: '2026-01-01', perfect: '2026-01-01' },
          rivals: { 1: { wins: 1, losses: 0, draws: 0, last: 'win', shuffle: false, streak: 1 } } }));
      }
      if (location.search.includes('entry=album')) Math.random = () => 0.01;
    }, language, collection);
    await page.goto(base + '/campaign/1?entry=album');
    await win(2);
    await shot('try');
    await press(s.rivalry.crownTry + ' · ' + s.stickers.rematch, true);
    await see('“' + s.rivalry.crownPoint + '”');
    await see(s.daily.hint);
    await wait(1500);
    await shot('opening');
    await win(3);
    await see(s.rivalry.crowned);
    await shot('won');
    if (language === 'ko') {
      await press('✦ ' + s.stickers.again);
      await see(s.rivalry.stopStreak(3));
      await win(4);
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crowned));
    }
    await press(s.stickers.back);
    await see(s.rivalry.crowns + ' 1/5');
    await page.reload();
    await see(s.rivalry.crowns + ' 1/5');
    const label = s.league.opponents[0] + ' · ' + s.stickers.shiny + ' · ' + s.rivalry.crowns;
    await page.waitForFunction(text => {
      const sticker = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === text);
      return [...(sticker?.querySelectorAll('img') ?? [])].some(img =>
        img.complete && img.naturalWidth > 0 && decodeURIComponent(img.src).includes('/pieces/crown.png'));
    }, { timeout: 12000 }, label);
    await wait(500);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crownTry));
    await shot('album');
    assert.deepEqual(errors, []);
    console.log('PASS', language, '2 → crown challenge → crown → album');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-500));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) await Promise.all(languages.slice(i, i + 2).map(play));
} finally {
  await browser.close();
}
