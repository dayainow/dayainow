// node --import ./scripts/register-ts.mjs scripts/smoke-medals.mjs http://localhost:8081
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

async function check(mode, language, seed) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap } = puzzlePage(page);
  const s = dictionaries[language];
  const t = s.skins;
  const shuffle = mode !== 'first';
  const shot = async name => {
    await wait(name === 'result' ? 1500 : 500);
    await page.screenshot({ path: out + '/medal-' + mode + '-' + name + '-' + language + '.png' });
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  try {
    await page.setViewport({ width: 320, height: 568 });
    await page.evaluateOnNewDocument((language, seed, shuffle) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, ...seed }));
      window.originalRandom = Math.random;
      if (shuffle) Math.random = () => 0.01;
    }, language, seed, shuffle);
    await page.goto(base + (shuffle ? '/campaign/1?entry=album' : '/skins?preview=dragon'));
    if (!shuffle) await press(t.play);
    await see(shuffle ? s.daily.hint : s.campaign.hint);
    await page.evaluate(() => { Math.random = () => 0.01; });
    const moves = shuffle ? [[16, 11], [11, 5], [5, 0]] : [[15, 10], [10, 6], [6, 1]];
    for (const [from, to] of moves) {
      await tap(from); await tap(to);
      await wait(850);
    }
    // 대국 수순만 고정한다. 다음 화면의 라우팅 키는 서로 달라야 한다.
    await page.evaluate(() => { Math.random = window.originalRandom; });
    await press(s.evolution.continue);
    const expected = { ...seed.skinFirstWins, [seed.pieceSkin]: 1 };
    const count = Object.keys(expected).length + '/6';
    await see(t.firstWins + ' · ' + count);
    const saved = await read();
    assert.deepEqual(saved.skinFirstWins, expected);
    if (shuffle) assert.deepEqual(saved.campaign, seed.campaign);
    await shot('result');
    const label = mode === 'first' ? t.seeSet(t.names.fox) : mode === 'unlock' ? '✦ ' + t.unlocked : t.allMedals;
    await press(label + ' ›');
    await see(count);
    const preview = mode === 'first' ? 'fox' : 'grove';
    assert.equal(new URL(page.url()).searchParams.get('preview'), preview);
    if (mode === 'complete') {
      await see(t.photoHint);
      await see(t.names.grove + ' · 6/6');
      await shot('photo');
      await press(s.shareCard.close);
      await page.waitForFunction(() => !new URL(location.href).searchParams.has('photo'));
    }
    await shot('collection');
    assert.deepEqual(await read(), saved); // 다음 스킨을 열어 봐도 착용 상태는 그대로
    await page.reload();
    await see(count);
    await press(t.names[seed.pieceSkin], true);
    await see(t.firstOpponent(s.league.opponents[0]));
    await shot('keepsake');
    if (mode === 'first') {
      await press(t.names.fox, true);
      await press(t.use);
      await press(t.play);
      await see(s.campaign.hint);
      assert.equal(page.url(), base + '/campaign/2?entry=skins');
      await tap(15); await tap(10);
      await see(s.battle.movesUsed(1));
      assert.equal((await read()).pieceSkin, 'fox');
    }
    assert.deepEqual((await read()).skinFirstWins, expected);
    assert.deepEqual(errors, []);
    console.log('PASS', mode, language, count, 'win → preview → reload → first opponent');
  } catch (error) {
    await shot('failed');
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await check('first', 'ko', { pieceSkin: 'dragon' });
  await check('unlock', 'fr', { pieceSkin: 'fox', campaign: { 1: 2 } });
  await check('complete', 'ko', {
    pieceSkin: 'grove', campaign: { 1: 3 }, shiny: { 1: true },
    skinFirstWins: { dragon: 1, fox: 1, mech: 1, classic: 1, stellar: 1 },
  });
} finally {
  await browser.close();
}
