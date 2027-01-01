// node --import ./scripts/register-ts.mjs scripts/smoke-medal-rematch.mjs http://localhost:8081 [--challenge] [--equip] [ko en ...]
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
const challenge = process.argv.includes('--challenge');
const equip = process.argv.includes('--equip');
const path = route => new URL(base + route).pathname;
const seed = {
  onboarded: true, guideDone: true, pieceSkin: 'fox',
  campaign: { 1: 3, 2: 2, 3: 1 }, skinFirstWins: challenge ? { fox: 2 } : { dragon: 1 },
  ...(challenge && { rivals: { 1: { wins: 2, losses: 0, draws: 0, streak: 2, last: 'win', shuffle: false } } }),
};

async function check(language) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const s = dictionaries[language];
  const { see, press, tap, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(name === 'win' ? 1500 : 450);
    await page.screenshot({ path: out + (challenge ? '/medal-challenge-' : '/medal-rematch-') + name + '-' + language + '.png' });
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
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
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
    const win = challenge || equip || language === 'ko';
    if (win) await page.evaluate(() => { window.originalRandom = Math.random; Math.random = () => 0.01; });
    const rematch = s.skins.rematchWith(s.skins.names.dragon) + ' ›';
    const offer = s.skins.medalChallenge(s.league.opponents[0]);
    await press(challenge ? offer + ' · ' + rematch : rematch, true);
    await see(s.daily.hint);
    const url = new URL(page.url());
    assert.equal(url.pathname, path('/campaign/1'));
    assert.equal(url.searchParams.get('entry'), challenge ? 'medal-challenge' : 'medal');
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
      assert.deepEqual(saved.skinFirstWins, { ...seed.skinFirstWins, dragon: 1 });
      assert.deepEqual(saved.shiny, { 1: true });
      if (challenge) {
        await see(s.skins.firstWins + ' · 2/6');
        await see(s.rivalry.crowned);
        assert.equal(saved.rivals[1].streak, 3);
        assert.equal(saved.rivals[1].crowned, true);
      } else {
        assert.deepEqual(saved.rivals[1], { wins: 1, losses: 0, draws: 0, streak: 1, last: 'win', shuffle: true });
      }
      const wear = s.skins.names.dragon + ' · ' + s.skins.use;
      const preview = skin => page.waitForFunction((name, skin) => [...document.querySelectorAll('div')].some(el => {
        if (!el.innerText.startsWith(name) || el.querySelectorAll('img').length !== 1) return false;
        const image = el.querySelector('img');
        return image.naturalWidth && decodeURIComponent(image.src).includes('/pieces/' + skin + '/');
      }), { timeout: 12000 }, s.league.nextOpponent(s.league.opponents[3]), skin);
      await preview('fox');
      if (equip) {
        if (language === 'ko') {
          // 이 한 번의 착용만 저장 실패시킨다. 전적은 그대로 두고 같은 버튼으로 다시 시도한다.
          await page.evaluate(() => {
            const write = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, value) {
              if (key === 'progress:v1' && JSON.parse(value).pieceSkin === 'dragon') {
                Storage.prototype.setItem = write;
                throw new DOMException('storage full', 'QuotaExceededError');
              }
              return write.call(this, key, value);
            };
          });
          await press(wear, true);
          await see(s.review.pinFailed);
          await preview('fox');
          assert.deepEqual(await read(), saved);
        }
        await press(wear, true);
        await preview('dragon');
        await see(s.themes.inUse);
        await shot('equipped');
        assert.deepEqual(await read(), { ...saved, pieceSkin: 'dragon' });
      }
      await press(s.stickers.next);
      await see(s.campaign.hint);
      assert.equal(new URL(page.url()).pathname, path('/campaign/4'));
      await board(equip ? 'dragon' : 'fox', 19);
      await shot('next');
      if (equip) {
        await page.reload();
        await board('dragon', 19);
        assert.deepEqual(await read(), { ...saved, pieceSkin: 'dragon' });
        assert.deepEqual(errors, []);
        console.log('PASS', language, challenge ? 'challenge' : 'rematch', '→ equip dragon → stage 4 → reload');
        return;
      }
      assert.deepEqual(await read(), saved);
      if (challenge) {
        await page.goto(url.href);
        await page.waitForFunction(expected => location.pathname === expected, {}, path('/skins'));
        await press(s.skins.names.dragon, true);
        await see(s.skins.firstOpponent(s.league.opponents[0]));
        await shot('earned');
        assert.deepEqual(await read(), saved);
        assert.deepEqual(errors, []);
        console.log('PASS', language, 'dragon challenge → medal, crown and shiny → fox restored → stale challenge closed');
        return;
      }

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
  const selected = process.argv.slice(3).filter(arg => arg !== '--challenge' && arg !== '--equip');
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) await Promise.all(languages.slice(i, i + 2).map(check));
} finally {
  await browser.close();
}
