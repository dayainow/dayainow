// node --import ./scripts/register-ts.mjs scripts/smoke-rivals.mjs http://localhost:8082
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
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function play(language, master = false) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
  await page.setViewport({ width: 320, height: 568 });
  if (language === 'fr') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument((language, master) => {
    if (!localStorage.getItem('progress:v1')) {
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true,
        campaign: master ? { 1: 3, 2: 2, 3: 1, 4: 1 } : {} }));
    }
    Math.random = () => 0.01;
  }, language, master);
  const { see, click, tap, press } = puzzlePage(page);
  const read = (key = 'progress:v1') => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const shot = async name => {
    await wait(name === 'album' ? 500 : 1500);
    await page.screenshot({ path: out + '/' + name + '-' + language + '.png' });
  };
  const mate = async (moves, label) => {
    for (const [from, to] of moves) {
      await tap(from); await tap(to);
      await wait(760);
    }
    await see(s.evolution.continue);
    await click(s.evolution.continue);
    await see(label);
  };

  try {
    await page.goto(base + (master ? '/campaign/5' : '/campaign/1?firstBattle=1'));
    if (master) {
      await see(s.league.start);
      await click(s.league.start);
    }
    await see(s.campaign.hint);
    await wait(550);
    await mate(master ? [[16, 11], [11, 7], [21, 12], [7, 3]] : [[15, 10], [10, 6], [6, 1]], s.stickers.collected);
    await see(s.skins.firstWins + ' · 1/6');
    await see(s.skins.seeSet(s.skins.names.dragon));
    await shot(master ? 'master' : 'victory');
    const rematch = '✦ ' + s.stickers.rematch;
    const controls = await page.evaluate(labels => labels.map(label => {
      const button = [...document.querySelectorAll('[role="button"]')].find(el =>
        el.innerText.trim() === label || el.getAttribute('aria-label') === label);
      const r = button.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
        button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }), [s.skins.seeSet(s.skins.names.dragon) + ' ›', rematch, s.stickers.back, s.review.open]);
    assert.ok(controls.every(Boolean), language + ' ' + controls);
    const before = await read();
    assert.equal(before.campaign[master ? 5 : 1], 3);
    assert.deepEqual(before.skinFirstWins, { classic: master ? 5 : 1 });
    if (master) {
      await see(s.league.badgeEarned(s.league.badgeNames[0]));
      await click(s.demo.nextCapsule);
      await see(s.demo.getApp);
      await page.goto(base + '/campaign/6?entry=album');
      await see(s.demo.getApp);
    } else {
      await see(s.stickers.taunts[1]);
      await see(s.tactics.names.guard);
      await click(rematch);
      await see(s.daily.hint);
      await see(s.rivalry.afterWin[0]);
      await see(s.tactics.names.attack + ' ›');
      await shot('rival-return');
      await mate([[16, 11], [11, 5], [5, 0]], s.stickers.upgraded);
      await see(s.rivalry.streak(2));
      await see(s.skins.unlocked);
      await shot('shiny');
      const after = await read();
      assert.deepEqual(after.skinFirstWins, before.skinFirstWins);
      assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), s.skins.firstWins));
      assert.deepEqual(after.campaign, before.campaign);
      assert.deepEqual(after.shiny, { 1: true });
      assert.equal(after.rivals[1].streak, 2);
      await click(s.stickers.next);
      await see(s.league.opponents[1]);
      await see(s.tactics.names.guard + ' ›');
      await see(s.campaign.hint);
      await wait(500);
      await tap(15); await tap(10);
      await see(s.battle.movesUsed(1));
      await wait(300);
      const sample = await read('playtest:v1');
      if (base.endsWith(':8082')) assert.ok(sample);
      if (base.endsWith(':8081')) assert.equal(sample, null);
      if (sample) {
        for (const key of ['wins', 'leagueWins', 'shuffleWins', 'nextMoves', 'shuffleMoves']) assert.equal(sample[key], 1, key);
      }
      await page.goto(base + '/campaign');
      await see(s.stickers.shiny + ' 1/5');
      await click(s.stickers.rematch);
      await see(s.rivalry.score(2, 0, 0));
      await see(s.rivalry.crownTry);
      await shot('album');
      if (language === 'ko') {
        await press([s.league.opponents[0], s.rivalry.score(2, 0, 0) + ' · ' + s.rivalry.streak(2),
          '✦ ' + s.rivalry.crownTry + ' ›'].join('\n'));
      } else {
        await press(s.league.opponents[0] + ' · ' + s.stickers.shiny, true);
      }
      await see(s.daily.hint);
      await see(s.rivalry.crownPoint);
      await page.goto(base + '/campaign/2?entry=album');
      await see(s.stickers.rule);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, master ? 'badge + demo gate' : 'win → rematch → shiny → next move → album');
  } catch (e) {
    await shot('fail');
    console.error(language, page.url(), (await page.evaluate(() => document.body.innerText)).slice(-500));
    throw e;
  } finally {
    await context.close();
  }
}

try {
  const languages = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) {
    await Promise.all(languages.slice(i, i + 2).map(language => play(language)));
  }
  await play('ko', true);
} finally {
  await browser.close();
}
