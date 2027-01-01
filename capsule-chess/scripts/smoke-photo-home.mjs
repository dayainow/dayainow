// node --import ./scripts/register-ts.mjs scripts/smoke-photo-home.mjs http://localhost:8081 [--draw | --demo-limit] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const draw = process.argv.includes('--draw');
const demoLimit = process.argv.includes('--demo-limit');
const stage = draw ? 4 : 5;
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const opening = buildStageBoard(getStage(stage), true, () => 0.01).flat();
const seed = {
  onboarded: true, guideDone: true, pieceSkin: 'mech',
  campaign: { 1: 3, 2: 3, 3: 3, 4: 2, 5: 2 }, shiny: { 1: true },
  skinFirstWins: { dragon: 1, fox: stage, mech: 2, classic: 1, stellar: 3, grove: 1 },
  photoStars: draw ? ['dragon'] : ['dragon', 'mech', 'classic', 'stellar', 'grove'],
};

// 전체판에서 받은 여섯 번째 단계의 메달도 체험판 사진에는 남는다.
if (demoLimit) {
  seed.campaign[6] = 1;
  seed.skinFirstWins.grove = 6;
}

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, foxOpening, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await new Promise(resolve => setTimeout(resolve, 500));
    await page.screenshot({ path: out + '/photo-home-' + (draw ? 'draw-' : '') + name + '-' + language + '.png' });
  };
  const goldLabel = s.skins.photo + ' · ★ 6/6';
  const hasButton = label => page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
    .some(el => el.getAttribute('aria-label') === label), label);
  const start = async retry => {
    const label = [s.skins.photo, '★ ' + seed.photoStars.length + '/6', retry ? s.stickers.sameSetup : s.skins.nextPhotoStar,
      s.skins.names.fox, s.league.opponents[stage - 1]].join(' · ');
    await see(retry ? s.stickers.sameSetup : s.skins.nextPhotoStar);
    assert.ok(!await hasButton(goldLabel));
    await shot(retry ? 'retry' : 'next');
    await press(label, true);
    await see(s.battle.movesUsed(0));
    await foxOpening(opening);
    const url = new URL(page.url());
    assert.equal(url.pathname, new URL(base + '/campaign/' + stage).pathname);
    assert.equal(url.searchParams.get('skin'), 'fox');
    assert.equal(url.searchParams.get('entry'), retry ? 'photo-retry' : 'medal');
  };
  const play = async moves => {
    for (const [from, to] of moves) {
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
      await tap(from); await tap(to);
    }
  };
  const openCollection = async won => {
    const t = s.skins;
    const rematch = skin => t.rematchWith(t.names[skin]) + ' ›';
    await page.waitForFunction(label => {
      const card = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
      const pieces = [...(card?.querySelectorAll('img') ?? [])];
      return pieces.length === 6 && pieces.every(img => img.naturalWidth > 0)
        && decodeURIComponent(pieces[0].src).includes('/pieces/mech/wK.');
    }, { timeout: 8000 }, goldLabel);
    await shot('gold');
    await press(goldLabel, true);
    await see(t.photoDone);
    await see(t.names.mech + ' · 6/6');
    if (demoLimit) {
      await press(t.names.grove, true);
      await see(t.firstOpponent(s.league.opponents[5]));
      assert.ok(!await hasButton(rematch('grove')));
    }
    await press(t.names.fox, true);
    await see(t.firstOpponent(s.league.opponents[stage - 1]));
    await shot('friends');
    assert.deepEqual(await page.evaluate(() => window.shares), []);
    await press(s.shareCard.shareText);
    const shares = await page.evaluate(() => window.shares);
    assert.equal(shares.length, 1);
    assert.ok(shares[0].includes(t.names.fox) && shares[0].endsWith(goldLabel));
    await press(s.shareCard.close);
    await press(goldLabel, true);
    await see(t.names.mech + ' · 6/6');
    await press(t.names.fox, true);
    await withFixedMoves(async () => {
      await press(rematch('fox'), true);
      await foxOpening(opening);
      const url = new URL(page.url());
      assert.equal(url.pathname, new URL(base + '/campaign/' + stage).pathname);
      assert.equal(url.searchParams.get('entry'), 'medal');
      assert.equal(url.searchParams.get('skin'), 'fox');
      await play([[15, 10]]);
      await see(s.battle.movesUsed(1));
    });
    assert.deepEqual(await read(), won);
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, seed) => {
      window.shares = [];
      Object.defineProperty(navigator, 'share', { value: async data => window.shares.push(data.text) });
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify(seed));
    }, language, seed);
    await page.goto(base + '/');
    await withFixedMoves(async () => {
      await start(false);
      await play(draw ? [[15, 10], [21, 15], [15, 21], [21, 15], [15, 21]] : [[18, 13], [13, 9], [15, 10], [22, 14]]);
      await see(s.stickers.sameSetup);
    });
    const lost = await read();
    assert.equal(lost.photoRetry, 'fox');
    assert.equal(lost.rivals[stage][draw ? 'drawnOrder' : 'lostOrder'], 'NBQKR');
    assert.deepEqual(lost.photoStars, seed.photoStars);
    // 다른 난수에서 다시 열어도 같은 판이어야 한다.
    await page.goto(base + '/');
    await page.evaluate(() => { Math.random = () => 0.9; });
    await start(true);
    await shot('board');
    assert.deepEqual(await read(), lost);
    const retryUrl = page.url();
    await withFixedMoves(() => play(draw ? [[15, 10], [10, 6], [17, 11], [22, 7]] :
      [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]]));
    await see(draw ? '★ 2/6' : '★ 6/6');
    const won = await read();
    assert.equal(won.photoRetry, undefined);
    assert.deepEqual(won.photoStars, ['dragon', 'fox', ...seed.photoStars.slice(1)]);
    for (const key of ['campaign', 'pieceSkin', 'skinFirstWins']) assert.deepEqual(won[key], seed[key]);
    await page.goto(base + '/');
    await see(s.stickers.back);
    if (draw) await see(s.skins.nextPhotoStar);
    else assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.skins.nextPhotoStar));
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.stickers.sameSetup));
    if (draw) assert.ok(!await hasButton(goldLabel));
    else await openCollection(won);
    await page.goto(retryUrl);
    await page.waitForFunction(path => location.pathname === path, { timeout: 10000 }, new URL(base + '/skins').pathname);
    assert.deepEqual(await read(), won);
    assert.deepEqual(errors, []);
    console.log('PASS', language, draw ? 'draw → next star' : 'loss → gold photo → mock share → rematch', '→ stale link rejected');
  } catch (error) {
    await shot('failure');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(0, 400));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const selected = process.argv.slice(3).filter(arg => !arg.startsWith('--'));
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) await Promise.all(languages.slice(i, i + 2).map(check));
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
