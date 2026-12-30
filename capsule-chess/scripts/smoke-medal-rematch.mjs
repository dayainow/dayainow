// node --import ./scripts/register-ts.mjs scripts/smoke-medal-rematch.mjs http://localhost:8081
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
const seed = {
  onboarded: true, guideDone: true, pieceSkin: 'fox',
  campaign: { 1: 3, 2: 2, 3: 1 }, skinFirstWins: { dragon: 1 },
};

async function check(language) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const s = dictionaries[language];
  const { see, press, tap, withFixedMoves } = puzzlePage(page);
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(name === 'win' ? 1500 : 450);
    await page.screenshot({ path: out + '/medal-rematch-' + name + '-' + language + '.png' });
  };
  // 미리보기나 뒤에 남은 화면을 빼고 실제로 누를 수 있는 판의 기물만 센다.
  const board = (skin, count) => page.waitForFunction((skin, count) =>
    [...document.querySelectorAll('div')].some(el => {
      if (getComputedStyle(el).borderTopWidth !== '4px' || el.querySelectorAll('div[tabindex="0"]').length !== 25) return false;
      const r = el.getBoundingClientRect();
      if (!r.width || !el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2))) return false;
      const pieces = [...el.querySelectorAll('img')];
      return pieces.length === count && pieces.every(img => img.complete && img.naturalWidth &&
        decodeURIComponent(img.src).includes('/pieces/' + skin + '/'));
    }), { timeout: 12000 }, skin, count);

  try {
    await page.setViewport({ width: 320, height: 568 });
    await page.evaluateOnNewDocument((language, seed) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify(seed));
    }, language, seed);
    await page.goto(base + '/skins?preview=dragon');
    await see(s.skins.use);
    await shot('offer');
    const before = await read();
    assert.equal(before.pieceSkin, seed.pieceSkin);
    assert.deepEqual(before.campaign, seed.campaign);
    assert.deepEqual(before.skinFirstWins, seed.skinFirstWins);
    const win = language === 'ko';
    if (win) await page.evaluate(() => { window.originalRandom = Math.random; Math.random = () => 0.01; });
    await press(s.skins.rematchWith(s.skins.names.dragon) + ' ›', true);
    await see(s.daily.hint);
    const url = new URL(page.url());
    assert.equal(url.pathname, '/campaign/1');
    assert.equal(url.searchParams.get('entry'), 'medal');
    assert.equal(url.searchParams.get('skin'), 'dragon');
    await board('dragon', 16);
    await shot('board');
    assert.deepEqual(await read(), before);
    await tap(16); await tap(11);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(await read(), before);

    if (win) {
      for (const [from, to] of [[11, 5], [5, 0]]) {
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from); await tap(to);
      }
      await page.evaluate(() => { Math.random = window.originalRandom; });
      await press(s.evolution.continue);
      await see(s.stickers.upgraded);
      await shot('win');
      const saved = await read();
      assert.equal(saved.pieceSkin, 'fox');
      assert.deepEqual(saved.campaign, seed.campaign);
      assert.deepEqual(saved.skinFirstWins, seed.skinFirstWins);
      assert.deepEqual(saved.shiny, { 1: true });
      assert.deepEqual(saved.rivals[1], { wins: 1, losses: 0, draws: 0, streak: 1, last: 'win', shuffle: true });
      await press(s.stickers.next);
      await see(s.campaign.hint);
      assert.equal(new URL(page.url()).pathname, '/campaign/4');
      await board('fox', 19);
      await shot('next');
      assert.deepEqual(await read(), saved);

      // 첫 승 스킨으로 마지막 스티커를 따면 기념 카드에만 그 스킨이 남고 평소 착용은 유지된다.
      await page.evaluate(() => {
        const current = JSON.parse(localStorage.getItem('progress:v1'));
        const crown = { wins: 3, draws: 0, losses: 0, streak: 3, last: 'win', shuffle: true };
        localStorage.setItem('progress:v1', JSON.stringify({ ...current,
          campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }, shiny: { 2: true, 3: true, 4: true, 5: true },
          rivals: { 1: crown, 2: crown, 3: crown, 4: crown, 5: crown },
        }));
      });
      await page.goto(base + '/skins?preview=dragon');
      await see(s.skins.use);
      await withFixedMoves(async () => {
        await press(s.skins.rematchWith(s.skins.names.dragon) + ' ›', true);
        await board('dragon', 16);
        for (const [from, to] of [[16, 11], [11, 5], [5, 0]]) {
          await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
            el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
          await tap(from); await tap(to);
        }
      });
      await press(s.evolution.continue);
      await press(s.shareCard.viewCollection, true);
      await see(s.shareCard.collectionComplete);
      await page.waitForFunction(() => [...document.querySelectorAll('div')].some(el =>
        el.offsetWidth === 300 && el.offsetHeight === 300 && [...el.querySelectorAll('img')].filter(img =>
          img.complete && img.naturalWidth && decodeURIComponent(img.src).includes('/pieces/dragon/')).length === 6));
      await shot('keepsake');
      await press(s.shareCard.close);
      await see(s.shareCard.viewCollection);
      const complete = await read();
      assert.equal(complete.pieceSkin, 'fox');
      assert.equal(complete.shiny[1], true);
      assert.deepEqual(complete.skinFirstWins, seed.skinFirstWins);
      console.log('PASS', language, 'medal → last shiny → dragon keepsake, fox still equipped');
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'medal → dragon rematch', win ? '→ shiny → stage 4 with fox' : '→ first move, fox still equipped');
  } catch (error) {
    await shot('failed');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries)) await check(language);
} finally {
  await browser.close();
}
