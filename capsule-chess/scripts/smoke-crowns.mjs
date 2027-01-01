// node --import ./scripts/register-ts.mjs scripts/smoke-crowns.mjs http://localhost:8081 [--full] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const limit = process.argv.includes('--full') ? 20 : 5;
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function play(language) {
  const s = dictionaries[language];
  const nextId = limit === 5 ? 2 : 6;
  const chain = language !== 'ja';
  const campaign = chain ? Object.fromEntries(Array.from({ length: nextId }, (_, i) => [i + 1, i ? 2 : 3])) : { 1: 3 };
  const collection = { campaign, shiny: chain ? { 1: true, [nextId]: true } : { 1: true },
    pieceSkin: 'fox', skinFirstWins: { fox: 1 } };
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press } = puzzlePage(page, { touch: true });
  const shot = name => page.screenshot({ path: out + '/crown-' + name + '-' + language + '.png' });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const meter = async streak => {
    const label = streak === 2 ? s.rivalry.crownPoint : s.rivalry.crownRun(2);
    await page.waitForFunction((label, streak) => [...document.querySelectorAll('[aria-label]')].some(el => {
      if (el.getAttribute('aria-label') !== label || el.innerText !== streak + '/3') return false;
      const img = el.querySelector('img');
      const box = el.getBoundingClientRect();
      return img?.naturalWidth > 0 && decodeURIComponent(img.src).includes('/pieces/crown.') &&
        box.right <= innerWidth && box.bottom <= innerHeight && el.parentElement.scrollWidth <= el.parentElement.clientWidth;
    }), { timeout: 12000 }, label, streak);
  };
  const runButton = async (streak, goal, id, victory = false) => {
    const label = [s.league.opponents[id - 1], s.stickers.rematch, goal].join(' · ');
    await page.waitForFunction((label, streak, mode, normal) => {
      const row = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
      if (mode && (!row?.innerText.includes(mode) || !document.body.innerText.includes(normal))) return false;
      return row?.innerText.includes(streak + '/3') && [...row.querySelectorAll('img')].some(img =>
        img.naturalWidth > 0 && decodeURIComponent(img.src).includes('/pieces/crown.'));
    }, { timeout: 12000 }, label, streak, victory && s.stickers.rematch, s.stickers.normal + ' · ' + s.league.opponents[1]);
    return label;
  };
  const startRun = async (streak, goal, id = 1) => {
    await see(s.stickers.album);
    const saved = await read();
    await press(s.stickers.rematch);
    const label = await runButton(streak, goal, id);
    await wait(400);
    await shot(id === 1 ? 'run-' + streak : 'pick-' + id);
    await page.evaluate(() => { window.realRandom = Math.random; Math.random = () => 0.01; });
    await press(label, true);
    await see(s.battle.movesUsed(0));
    await see(goal);
    await meter(streak);
    assert.equal(page.url(), base + '/campaign/' + id + '?entry=crown');
    assert.deepEqual(await read(), saved);
  };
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
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, collection, other) => {
      if (!localStorage.getItem('progress:v1')) {
        const first = { wins: 1, losses: 0, draws: 0, last: 'win', shuffle: false, streak: 1 };
        localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
        localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, ...collection,
          achievements: { first_win: '2026-01-01', first_evolution: '2026-01-01', perfect: '2026-01-01' },
          rivals: { 1: first, ...(other && { [other]: first }) } }));
      }
    }, language, collection, chain && nextId);
    await page.goto(base + '/campaign');
    await startRun(1, s.rivalry.crownRun(2));
    await win(2);
    await shot('try');
    const finish = await runButton(2, s.rivalry.crownPoint, 1, true);
    if (chain) {
      const second = await read();
      await press(finish, true);
      await see('“' + s.rivalry.crownPoint + '”');
      await meter(2);
      assert.deepEqual(await read(), second);
    } else {
      await page.evaluate(() => { Math.random = window.realRandom; });
      await press(s.stickers.back);
      await see(s.stickers.rule);
      await page.reload();
      await startRun(2, s.rivalry.crownPoint);
    }
    await see(s.daily.hint);
    await wait(1500);
    await shot('opening');
    if (language === 'ko') {
      const saved = await read();
      await tap(16); await tap(11);
      await see(s.battle.movesUsed(1));
      await press(s.game.undo);
      await see(s.battle.movesUsed(0));
      await meter(2);
      assert.deepEqual(await read(), saved);
    }
    await win(3);
    await see(s.rivalry.crowned);
    await shot('won');
    if (chain) {
      const third = await read();
      const followup = await runButton(1, s.rivalry.crownRun(2), nextId, true);
      await page.evaluate(() => { Math.random = window.realRandom; });
      await press(followup, true);
      await see(s.battle.movesUsed(0));
      await see(s.rivalry.crownRun(2));
      await meter(1);
      assert.equal(page.url(), base + '/campaign/' + nextId + '?entry=crown-next');
      assert.deepEqual(await read(), third);
      await tap(16); await tap(11);
      await see(s.battle.movesUsed(1));
      assert.deepEqual(await read(), third);
      await page.goto(base + '/campaign');
    } else {
      await press('✦ ' + s.stickers.again);
      await see(s.rivalry.stopStreak(3));
      assert.ok(!await page.evaluate(() => /[12]\/3/.test(document.body.innerText)));
      await win(4);
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crowned));
      await page.evaluate(() => { Math.random = window.realRandom; });
      await press(s.stickers.back);
    }
    await see(s.rivalry.crowns + ' 1/' + limit);
    const won = await read();
    // 왕관을 딴 뒤에는 이전 추천 주소로 다시 들어가도 앨범으로 돌아온다.
    await page.goto(base + '/campaign/1?entry=crown');
    await see(s.rivalry.crowns + ' 1/' + limit);
    assert.equal(page.url(), base + '/campaign');
    await press(s.stickers.rematch);
    const label = s.league.opponents[0] + ' · ' + s.stickers.shiny + ' · ' + s.rivalry.crowns;
    await page.waitForFunction(text => {
      const sticker = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === text);
      return [...(sticker?.querySelectorAll('img') ?? [])].some(img =>
        img.complete && img.naturalWidth > 0 && decodeURIComponent(img.src).includes('/pieces/crown.'));
    }, { timeout: 12000 }, label);
    await wait(500);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crownTry));
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crownPoint));
    assert.deepEqual(await read(), won);
    await shot('album');
    if (language === 'ko') {
      // 같은 2연승 기록이라도 체험판은 2단계, 전체판은 보상 두 개가 걸린 6단계를 추천한다.
      await page.evaluate(saved => {
        const two = { wins: 2, losses: 0, draws: 0, last: 'win', shuffle: false, streak: 2 };
        localStorage.setItem('progress:v1', JSON.stringify({ ...saved,
          campaign: { 1: 3, 2: 2, 3: 2, 4: 1, 5: 1, 6: 2 }, shiny: { 1: true, 2: true },
          rivals: { ...saved.rivals, 2: two, 6: two } }));
      }, won);
      await page.reload();
      if (limit === 5) await startRun(2, s.rivalry.crownPoint, 2);
      else await startRun(2, s.rivalry.crownAndShiny, 6);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, chain ? '2 → crown → next run ' + nextId : '2 → reload → crown → 4');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-500));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const selected = process.argv.slice(3).filter(arg => arg !== '--full');
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) await Promise.all(languages.slice(i, i + 2).map(play));
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
