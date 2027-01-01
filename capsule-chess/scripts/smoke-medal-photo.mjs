// node --import ./scripts/register-ts.mjs scripts/smoke-medal-photo.mjs http://localhost:8081 [--final|--next|--chain] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const final = process.argv.includes('--final');
const chain = process.argv.includes('--chain');
const next = process.argv.includes('--next') || chain;
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function check(language) {
  const s = dictionaries[language];
  const t = s.skins;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await new Promise(resolve => setTimeout(resolve, 450));
    await page.screenshot({ path: out + '/medal-photo-' + name + '-' + language + '.png' });
  };
  const lead = async skin => {
    await see(t.names[skin] + ' · 6/6');
    await page.waitForFunction(skin => [...document.querySelectorAll('div')].some(el => {
      if (el.offsetWidth !== 300 || el.offsetHeight !== 300) return false;
      const images = [...el.querySelectorAll('img')];
      if (images.length !== 6 || !images.every(img => img.complete && img.naturalWidth)) return false;
      const names = images.map(img => decodeURIComponent(img.src).split('/pieces/')[1]?.split('.')[0]);
      return names.includes((skin === 'classic' ? '' : skin + '/') + 'wK') &&
        new Set(names.map(name => name.includes('/') ? name.split('/')[0] : 'classic')).size === 6;
    }), { timeout: 6000 }, skin);
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(language => {
      // 플랫폼 공유창을 띄우거나 전송하지 않고 호출 내용만 검사한다.
      window.shares = [];
      Object.defineProperty(navigator, 'share', { value: async data => window.shares.push(data.text) });
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'mech', campaign: { 1: 3, 2: 2, 3: 1 }, shiny: { 1: true },
        skinFirstWins: { dragon: 1, fox: 2, mech: 3, classic: 1, stellar: 2 },
      }));
    }, language);
    await page.goto(base + '/skins?preview=dragon&photo=1');
    await see('5/6');
    assert.ok(!await page.evaluate(hint => document.body.innerText.includes(hint), t.photoHint));
    await page.evaluate((final, chain) => {
      const saved = JSON.parse(localStorage.getItem('progress:v1'));
      saved.skinFirstWins.grove = 3;
      if (final) saved.photoStars = ['fox', 'mech', 'classic', 'stellar', 'grove'];
      if (chain) saved.photoStars = ['fox', 'mech', 'stellar', 'grove'];
      localStorage.setItem('progress:v1', JSON.stringify(saved));
    }, final, chain);
    await page.goto(base + '/skins?preview=dragon');
    await see('6/6');
    const original = await read();
    await shot('wardrobe');
    const hidden = await page.evaluate(labels => labels.filter(label => {
      const button = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
      if (!button) return true;
      const r = button.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || !button.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 7));
    }), Object.values(t.names));
    assert.deepEqual(hidden, [], 'Every skin label must be reachable above the bottom buttons');
    await press(t.photo, true);
    await see(t.photoHint);
    await see(t.photoGoal);
    await see(final ? '★ 5/6' : chain ? '★ 4/6' : '★ 0/6');
    await lead('dragon');
    await shot('dragon');
    for (const skin of ['stellar', 'classic', 'grove', 'mech', 'fox']) {
      await press(t.names[skin], true);
      await lead(skin);
    }
    await shot('fox');
    assert.deepEqual(await page.evaluate(() => window.shares), []);
    await press(s.shareCard.shareText);
    const shares = await page.evaluate(() => window.shares);
    assert.equal(shares.length, 1);
    assert.ok(shares[0].includes(t.names.fox) && shares[0].includes(t.firstOpponent(s.league.opponents[1])));
    await press(s.shareCard.close);
    await see(t.firstOpponent(s.league.opponents[1]));
    await press(t.photo, true);
    await lead('fox');
    await press(t.names.dragon, true);
    await lead('dragon');
    const play = (label, skin, stage, before, firstOnly = false) => withFixedMoves(async () => {
      await press(label, true);
      await see(s.battle.movesUsed(0));
      await page.waitForFunction((skin, stage) => [...document.querySelectorAll('div')].some(board => {
        if (getComputedStyle(board).borderTopWidth !== '4px' || board.querySelectorAll('div[tabindex="0"]').length !== 25) return false;
        const pieces = [...board.querySelectorAll('img')];
        const dir = skin === 'classic' ? '' : skin + '/';
        return pieces.length === (stage === 1 ? 16 : 17) && pieces.every(img => {
          const path = decodeURIComponent(img.src).split('/pieces/')[1];
          return img.naturalWidth && path?.slice(0, path.lastIndexOf('/') + 1) === dir;
        });
      }), { timeout: 12000 }, skin, stage);
      const url = new URL(page.url());
      assert.equal(url.pathname, new URL(base + '/campaign/' + stage).pathname);
      assert.equal(url.searchParams.get('skin'), skin);
      assert.equal(url.searchParams.get('entry'), 'medal');
      for (const [from, to] of [[16, 11], [11, 5], [5, 0]]) {
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from); await tap(to);
        if (from === 16) {
          await see(s.battle.movesUsed(1));
          assert.deepEqual(await read(), before);
          if (firstOnly) return;
        }
      }
    });
    await play(t.rematchWith(t.names.dragon) + ' ›', 'dragon', 1, original);
    await press(s.evolution.continue);
    const count = final ? '★ 6/6' : chain ? '★ 5/6' : '★ 1/6';
    await see(count);
    await new Promise(resolve => setTimeout(resolve, 1100));
    await shot(final ? 'sixth-win' : 'star-win');
    const won = await read();
    assert.deepEqual(won.photoStars, ['dragon', ...(original.photoStars ?? [])]);
    for (const key of ['pieceSkin', 'campaign', 'skinFirstWins']) assert.deepEqual(won[key], original[key]);
    const noOffer = async () => assert.equal(await page.evaluate(text => document.body.innerText.includes(text), t.nextPhotoStar), false);
    if (final) await noOffer();
    if (next) {
      const skin = chain ? 'classic' : 'fox';
      const stage = chain ? 1 : 2;
      const label = ['★ ' + t.nextPhotoStar, s.league.opponents[stage - 1], t.rematchWith(t.names[skin])].join(' · ');
      await play(label, skin, stage, won, !chain);
      if (chain) {
        await press(s.evolution.continue);
        await see('★ 6/6');
        await noOffer();
        await shot('chain-done');
        const done = await read();
        assert.deepEqual(done.photoStars, ['dragon', 'fox', 'mech', 'classic', 'stellar', 'grove']);
        for (const key of ['pieceSkin', 'campaign', 'skinFirstWins']) assert.deepEqual(done[key], original[key]);
      }
      assert.deepEqual(errors, []);
      console.log('PASS', language, count, '→', skin, stage, chain ? '→ 6/6' : '→ first move', 'mech retained');
      return;
    }
    await press([t.photo, t.names.dragon, count].join(' · '), true);
    await lead('dragon');
    await see(count);
    await see(final ? t.photoDone : t.photoNext);
    await shot(final ? 'gold' : 'star');
    await page.reload();
    await lead('dragon');
    await see(count);
    await press(t.names.fox, true);
    await lead('fox');
    await see(final ? t.photoDone : t.photoGoal);
    await shot(final ? 'gold-fox' : 'star-fox');
    await press(s.shareCard.shareText);
    assert.deepEqual(await page.evaluate(() => window.shares.map(text => text.split('\n').at(-1))), [t.photo + ' · ' + count]);
    await press(s.shareCard.close);
    assert.deepEqual(await read(), won);
    assert.deepEqual(errors, []);
    console.log('PASS', language, '5 locked → six leads → dragon rematch →', count, '→ reload → mock share, mech retained');
  } catch (error) {
    await shot('failure');
    console.error(page.url(), errors, await page.evaluate(() => document.body.innerText.slice(-400)));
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
