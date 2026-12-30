// node --import ./scripts/register-ts.mjs scripts/smoke-close-rematch.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press, withFixedMoves, foxOpening } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: out + '/close-' + name + '-' + language + '.png' });
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(language => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
        shiny: { 5: true }, bestMoves: { 5: 8 }, skinFirstWins: { fox: 5 },
        highlights: [{ stageId: 5, shuffle: true, position: '.bk.rpqppBPnP.....PPN.QKR', from: 10, to: 6,
          openingOrder: 'NBQKR', setupBest: 5 }],
      }));
    }, language);
    await page.goto(base + '/highlights', { timeout: 60000 });
    await press([s.review.myPuzzles, 1, s.league.opponents[4], s.campaign.stage(5), s.stickers.rematch].join(' · '), true);
    await see('0/2');
    await tap(10); await tap(6);
    await press(s.league.opponents[4] + ' · ' + s.review.sameMatch, true);
    await see(s.campaign.beatBest(5, 4));
    await withFixedMoves(async () => {
      for (const [i, [from, to]] of [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]].entries()) {
        await see(s.battle.movesUsed(i));
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from); await tap(to);
      }
      await see(s.campaign.tiedBest(5));
      await see(s.campaign.oneAway);
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    await shot('retry');
    const saved = await read();
    assert.equal(saved.highlights[0].setupBest, 5);
    assert.equal(saved.bestMoves[5], 8);
    assert.equal(saved.rivals[5].wins, 1);
    await press(s.campaign.oneCloser(4), true);
    await see(s.battle.movesUsed(0) + ' / 4');
    await foxOpening(buildStageBoard(getStage(5), true, () => 0.01).flat());
    await tap(15); await tap(10);
    await see(s.battle.movesUsed(1) + ' / 4');
    assert.deepEqual(await read(), saved);
    assert.deepEqual(errors, []);
    console.log('PASS', language, '5 → 4 target, tie → retry → same board, first move');
  } catch (error) {
    await shot('failure');
    console.error(page.url(), errors, await page.evaluate(() => document.body.innerText.slice(-360)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const selected = process.argv.slice(3);
  for (const language of selected.length ? selected : Object.keys(dictionaries)) await check(language);
} finally {
  await browser.close();
}
