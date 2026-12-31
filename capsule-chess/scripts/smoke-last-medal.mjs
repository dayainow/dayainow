// node --import ./scripts/register-ts.mjs scripts/smoke-last-medal.mjs http://localhost:8081 [ko en ...]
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

async function check(language) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press, withFixedMoves } = puzzlePage(page, { touch: true });
  const s = dictionaries[language];
  const t = s.skins;
  const finalLabel = t.playForPhoto(t.names.grove) + ' ›';
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(name === 'fifth' ? 1550 : 500);
    await page.screenshot({ path: out + '/last-medal-' + name + '-' + language + '.png' });
  };
  const board = async (skin, entry = 'medal-challenge') => {
    await page.waitForFunction(skin => [...document.querySelectorAll('div')].some(el => {
      if (getComputedStyle(el).borderTopWidth !== '4px' || el.querySelectorAll('div[tabindex="0"]').length !== 25) return false;
      const r = el.getBoundingClientRect();
      if (!r.width || !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
      const pieces = [...el.querySelectorAll('img')];
      return pieces.length === 16 && pieces.every(img => img.naturalWidth && decodeURIComponent(img.src).includes('/pieces/' + skin + '/'));
    }), { timeout: 12000 }, skin);
    const url = new URL(page.url());
    assert.equal(url.pathname, '/campaign/1');
    assert.equal(url.searchParams.get('entry'), entry);
    assert.equal(url.searchParams.get('skin'), skin);
  };
  const win = async (action, skin, entry) => {
    await withFixedMoves(async () => {
      await press(action, true);
      await board(skin, entry);
      for (const [from, to] of [[16, 11], [11, 5], [5, 0]]) {
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from); await tap(to);
      }
    });
    await press(s.evolution.continue);
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument(language => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'mech', campaign: { 1: 3 },
        skinFirstWins: { fox: 1, mech: 1, classic: 1, stellar: 1 },
      }));
    }, language);
    await page.goto(base + '/skins?preview=dragon');
    await see('4/6');
    const before = await read();
    await win(t.medalChallenge(s.league.opponents[0]) + ' · ' + t.rematchWith(t.names.dragon) + ' ›', 'dragon');
    await see('5/6 · ' + t.oneWinToPhoto);
    await shot('fifth');
    const five = await read();
    assert.deepEqual(five.skinFirstWins, { ...before.skinFirstWins, dragon: 1 });
    assert.equal(five.shiny[1], true);
    assert.equal(five.pieceSkin, 'mech');
    await win(finalLabel, 'grove');
    await see(t.firstWins + ' · 6/6');
    await press(t.allMedals + ' ›', true);
    await see(t.photoHint);
    await see(t.names.grove + ' · 6/6');
    const six = await read();
    assert.deepEqual(six.skinFirstWins, { ...five.skinFirstWins, grove: 1 });
    assert.deepEqual(six.campaign, before.campaign);
    assert.equal(six.pieceSkin, 'mech');
    await shot('photo');

    // 같은 5/6 저장을 다시 열어 명시적인 미리 보기와 자동 추천을 구분한다.
    await page.evaluate(five => localStorage.setItem('progress:v1', JSON.stringify(five)), five);
    await page.goto(base + '/skins?preview=fox');
    await see(t.firstOpponent(s.league.opponents[0]));
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), t.oneWinToPhoto));
    await page.goto(base + '/skins');
    await see(t.oneWinToPhoto);
    await shot('wardrobe');
    const hidden = await page.evaluate(labels => labels.filter(label => {
      const el = [...document.querySelectorAll('[role="button"]')].find(b => b.getAttribute('aria-label') === label);
      if (!el) return true;
      const r = el.getBoundingClientRect();
      return r.left < 0 || r.right > innerWidth || !el.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 7));
    }), Object.values(t.names));
    assert.deepEqual(hidden, []);
    await press(t.names.fox, true);
    await see(t.firstOpponent(s.league.opponents[0]));
    await press(t.names.grove, true);
    await press(finalLabel, true);
    await board('grove');
    assert.deepEqual(await read(), five);
    if (language === 'ko') {
      // 일반전으로만 다섯 개를 모은 경우에는 잠금을 풀기 전까지 마지막 도전을 제시하지 않는다.
      await page.evaluate(saved => localStorage.setItem('progress:v1', JSON.stringify(saved)),
        { ...before, skinFirstWins: five.skinFirstWins });
      await page.goto(base + '/skins?preview=grove');
      await see(t.locked);
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), t.oneWinToPhoto));
      await press(t.names.fox, true);
      await win(t.rematchWith(t.names.fox) + ' ›', 'fox', 'medal');
      await see('5/6 · ' + t.oneWinToPhoto);
      await shot('unlocked');
      await press(finalLabel, true);
      await board('grove');
      assert.deepEqual((await read()).skinFirstWins, five.skinFirstWins);
      assert.equal((await read()).pieceSkin, 'mech');
      console.log('PASS', language, '5/6 locked → fox rematch → unlock → last medal challenge');
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, '4 → 5 + grove unlock → one tap → 6 + photo, wardrobe resumes 5/6, mech retained');
  } catch (error) {
    await shot('failure');
    console.error(page.url(), errors, await page.evaluate(() => document.body.innerText.slice(-400)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const languages = process.argv.slice(3);
  for (const language of languages.length ? languages : Object.keys(dictionaries)) await check(language);
} finally {
  await browser.close();
}
