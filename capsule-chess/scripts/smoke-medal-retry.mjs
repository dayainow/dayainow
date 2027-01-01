// node --import ./scripts/register-ts.mjs scripts/smoke-medal-retry.mjs http://localhost:8081 [--draw] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const draw = process.argv.includes('--draw');
const stage = draw ? 4 : 5;
const opening = buildStageBoard(getStage(stage), true, () => 0.01).flat();
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const seed = {
  onboarded: true, guideDone: true, pieceSkin: 'mech',
  campaign: { 1: 3, 2: 3, 3: 3, 4: 2, 5: 2 }, shiny: { 1: true },
  skinFirstWins: draw ? { dragon: 1, fox: 2, mech: 1, classic: 2, stellar: 3 } : { mech: 1 },
  rivals: { [stage]: { wins: 2, losses: 0, draws: 0, streak: 2, last: 'win', shuffle: false } },
};
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function check(language) {
  const s = dictionaries[language], t = s.skins;
  const challenge = id => draw ? t.playForPhoto(t.names.grove) + ' ›' :
    t.medalChallenge(s.league.opponents[id - 1]) + ' · ' + t.rematchWith(t.names.grove) + ' ›';
  const retry = [t.names.grove, draw ? s.rivalry.decider : s.rivalry.revenge, s.league.opponents[stage - 1],
    s.stickers.sameSetup].join(' · ');
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, skinOpening, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = (prefix = '') => page.screenshot({
    path: out + '/medal-retry-' + (draw ? 'draw-' : '') + prefix + language + '.png',
  });
  const start = async (label, entry) => {
    await press(label, true);
    await see(s.battle.movesUsed(0));
    await skinOpening(opening, 'grove');
    const url = new URL(page.url());
    assert.equal(url.pathname, new URL(base + '/campaign/' + stage).pathname);
    assert.equal(url.searchParams.get('entry'), entry);
    assert.equal(url.searchParams.get('skin'), 'grove');
  };
  const play = async moves => {
    for (const [from, to] of moves) {
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
      await tap(from); await tap(to);
    }
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, seed) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify(seed));
    }, language, seed);
    await page.goto(base + '/skins?preview=grove');
    await withFixedMoves(async () => {
      await start(challenge(stage), 'medal-challenge');
      await play(draw ? [[15, 10], [21, 15], [15, 21], [21, 15], [15, 21]] : [[18, 13], [13, 9], [15, 10], [22, 14]]);
      await see(s.stickers.sameSetup);
    });
    const lost = await read();
    assert.deepEqual(lost.medalRetry, { skin: 'grove', stageId: stage });
    assert.equal(lost.rivals[stage][draw ? 'drawnOrder' : 'lostOrder'], 'NBQKR');
    for (const key of ['campaign', 'pieceSkin', 'skinFirstWins', 'shiny']) assert.deepEqual(lost[key], seed[key]);

    // 연승이 끝나 추천 상대가 바뀐 상태에서 이전 스킨과 배치로 복귀한다.
    await page.goto(base + '/skins');
    await see(s.stickers.sameSetup);
    await page.evaluate(() => { Math.random = () => 0.9; });
    await new Promise(resolve => setTimeout(resolve, 400));
    await shot();
    const hidden = await page.evaluate(labels => labels.filter(label =>
      ![...document.querySelectorAll('[role="button"]')].some(el => {
        if (el.getAttribute('aria-label') !== label && el.innerText.trim() !== label) return false;
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.height >= 44 &&
          [r.top + 1, r.bottom - 1].every(y => el.contains(document.elementFromPoint(r.x + r.width / 2, y)));
      })), [retry, challenge(2), ...Object.values(t.names), t.use]);
    assert.deepEqual(hidden, []);
    await press(t.names.fox, true);
    await page.waitForFunction(label => !document.body.innerText.includes(label), {}, s.stickers.sameSetup);
    await press(t.names.grove, true);
    await start(retry, 'medal-retry');
    const retryUrl = page.url();
    assert.deepEqual(await read(), lost);
    await withFixedMoves(() => play(draw ? [[15, 10], [10, 6], [17, 11], [22, 7]] :
      [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]]));
    await see(t.firstWins + (draw ? ' · 6/6' : ' · 2/6'));
    const won = await read();
    assert.equal(won.medalRetry, undefined);
    assert.deepEqual(won.skinFirstWins, { ...seed.skinFirstWins, grove: stage });
    assert.deepEqual(won.shiny, { ...seed.shiny, [stage]: true });
    assert.equal(won.pieceSkin, seed.pieceSkin);
    assert.deepEqual(won.campaign, seed.campaign);
    await page.goto(retryUrl);
    await page.waitForFunction(path => location.pathname === path, { timeout: 10000 }, new URL(base + '/skins').pathname);
    assert.deepEqual(await read(), won);
    assert.deepEqual(errors, []);
    console.log('PASS', language, draw ? 'draw → retry → photo' : 'loss → retry → medal', '→ stale link rejected');
  } catch (error) {
    await shot('failure-');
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
