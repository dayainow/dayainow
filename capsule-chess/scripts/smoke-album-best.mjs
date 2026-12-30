// node --import ./scripts/register-ts.mjs scripts/smoke-album-best.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { press, see, tap, withFixedMoves } = puzzlePage(page);
  const shot = async (name, delay = 420) => {
    await wait(delay);
    await page.screenshot({ path: out + '/album-best-' + name + '-' + language + '.png' });
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const absent = async text => assert.ok(!await page.evaluate(t => document.body.innerText.includes(t), text), text);
  const pick = (id, best, target, stars) =>
    [s.league.opponents[id - 1], s.campaign.bestMoves(best), s.stickers.nextStar(target, stars)].join(' · ');
  const row = [s.league.opponents[2], s.rivalry.score(3, 0, 0) + ' · ' + s.rivalry.streak(3),
    s.campaign.retryBest(6)].join(' · ');
  const start = async (id, goal, entry = 'best') => {
    await see(s.battle.movesUsed(0));
    await see(goal + '\n' + s.stickers.noHelp);
    await see(s.campaign.hint);
    await absent(s.league.start);
    assert.equal(page.url(), base + '/campaign/' + id + '?entry=' + entry);
  };
  const play = moves => withFixedMoves(async () => {
    for (const [i, [from, to]] of moves.entries()) {
      await see(s.battle.movesUsed(i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.campaign.hint);
      await tap(from);
      await tap(to);
    }
  });
  const checkChoices = async (label, best, separate) => {
    const buttons = await page.evaluate(() => [...document.querySelectorAll('[role="button"]')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }).map(el => el.getAttribute('aria-label') || el.innerText.trim()));
    for (const item of [label, s.stickers.back, s.campaign.retryBest(best), s.review.open, s.shareCard.share]) {
      assert.equal(buttons.filter(b => b === item).length, 1, item);
    }
    assert.equal(buttons.includes(s.stickers.next), separate);
    if (separate) {
      assert.ok(buttons.includes('✦ ' + s.stickers.rematch));
      await see(s.league.nextOpponent(s.league.opponents[2]));
    } else {
      assert.ok(buttons.includes(s.rivalry.crownTry + ' · ' + s.stickers.rematch));
    }
  };
  const album = async () => {
    await page.goto(base + '/campaign');
    await see(s.stickers.nextStar(7, 3));
  };
  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(lang => {
      if (localStorage.getItem('progress:v1')) return;
      const win = { wins: 1, draws: 0, losses: 0, last: 'win', streak: 1, shuffle: false };
      localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', skinFirstWins: { fox: 1 },
        campaign: { 1: 2, 2: 1, 3: 3, 4: 2, 5: 3 }, bestMoves: { 1: 8, 2: 14, 3: 6, 4: 12 }, shiny: { 3: true },
        rivals: { 1: win, 2: { ...win, wins: 2, streak: 2 }, 3: { ...win, wins: 3, streak: 3, crowned: true },
          4: { ...win, last: 'lose', losses: 1, streak: 0, shuffle: true }, 5: win },
      }));
    }, language);
    await album();
    const before = await read();
    await see(s.rivalry.revenge);
    await see(s.rivalry.crownTry);
    await shot('pick');
    await press(s.stickers.rematch);
    await absent(s.stickers.nextStar(7, 3));
    await absent(s.campaign.bestMoves(6));
    await press(s.stickers.normal);
    await see(s.stickers.nextStar(7, 3));
    // 별 셋인 상대도 최단 기록 행에서 소개 화면 없이 바로 다시 둔다.
    const button = await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')]
      .find(el => el.getAttribute('aria-label') === label), { timeout: 12000 }, row);
    await button.evaluate(el => el.scrollIntoView({ block: 'center' }));
    await shot('list');
    await press(row, true);
    await start(3, s.campaign.retryBest(6));
    assert.deepEqual(await read(), before);
    await album();
    await press(pick(1, 8, 7, 3), true);
    await start(1, s.stickers.nextStar(7, 3));
    await shot('start', 1700);
    assert.deepEqual(await read(), before);
    // 첫 목표를 채우면 저장된 기록과 앨범의 다음 추천이 동시에 바뀐다.
    await play([[18, 13], [17, 12], [13, 9], [23, 8], [22, 18], [8, 13], [13, 3]]);
    await see(s.campaign.bestChange(8, 7));
    await shot('chain', 1400);
    const second = pick(2, 14, 13, 2);
    await checkChoices(second, 7, false);
    const after = await read();
    assert.deepEqual(after.bestMoves, { ...before.bestMoves, 1: 7 });
    assert.deepEqual(after.campaign, { ...before.campaign, 1: 3 });
    assert.equal(after.rivals[1].wins, 2);
    assert.deepEqual(after.shiny, before.shiny);
    assert.deepEqual(after.skinFirstWins, before.skinFirstWins);
    assert.equal(after.pieceSkin, 'fox');
    await press(second, true);
    await start(2, s.stickers.bothGoals(7, 13), 'best-next');
    await shot('two', 2100);
    assert.deepEqual(await read(), after);
    // 다음 별은 4단계가 가장 가깝다. 일반 진행인 3단계와 두 선택지가 모두 남는다.
    await play([[17, 12], [23, 5], [5, 0]]);
    await see(s.campaign.bestChange(14, 3));
    await shot('skip', 1400);
    const fourth = pick(4, 12, 9, 3);
    await checkChoices(fourth, 3, true);
    await see(s.league.capsule(1) + ' · ' + s.league.goldBadge);
    const wonTwo = await read();
    assert.deepEqual(wonTwo.bestMoves, { ...after.bestMoves, 2: 3 });
    assert.deepEqual(wonTwo.campaign, { ...after.campaign, 2: 3 });
    assert.equal(wonTwo.rivals[2].crowned, true);
    if (language === 'ko') {
      await press(fourth, true);
      await start(4, s.stickers.nextStar(9, 3), 'best-next');
      await shot('four', 1500);
      assert.deepEqual(await read(), wonTwo);
      // 연속 도전이 끝나면 직전 승리 화면을 거치지 않고 앨범으로 돌아간다.
      await page.goBack();
    } else {
      await press(s.stickers.back);
    }
    await page.waitForFunction(() => location.pathname === '/campaign');
    await see(s.stickers.album + ' · 5/');
    await see(s.stickers.nextStar(9, 3));
    await see('★ 14/15');
    // 추천이 마지막 별과 같을 때 캡슐 옆에 같은 대국으로 가는 버튼을 또 만들지 않는다.
    const duplicate = [s.league.goldBadge, s.league.opponents[3], s.stickers.nextStar(9, 3)].join(' · ');
    assert.equal(await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
      .some(el => el.getAttribute('aria-label') === label), duplicate), false);
    await absent(s.stickers.nextStar(7, 3));
    await absent(s.stickers.nextStar(13, 2));
    await shot('return');
    assert.deepEqual(await read(), wonTwo);
    if (language === 'ko') {
      // 예전 별만 남은 상대의 링크와, 기록이 있으나 앞 단계를 못 깬 링크를 막는다.
      await page.goto(base + '/campaign/5?entry=best-next');
      await see(s.stickers.nextStar(9, 3));
      assert.equal(page.url(), base + '/campaign');
      await page.evaluate(() => localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 3: 2 }, bestMoves: { 3: 9 },
      })));
      await page.goto(base + '/campaign/3?entry=best');
      await see(s.stickers.album + ' · 2/');
      assert.equal(page.url(), base + '/campaign');
      await absent(s.stickers.nextStar(8, 3));
      if (process.env.EXPO_PUBLIC_FULL_GAME !== '1') {
        await page.goto(base + '/campaign/6?entry=best');
        await see(s.demo.getApp);
      }
      // 별을 하나 더 따도 한 수 차이로 놓친 메이트가 있으면 그 판의 연습이 먼저다.
      await page.evaluate(() => localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 1, 2: 1 }, bestMoves: { 1: 14, 2: 14 },
      })));
      await page.goto(base + '/campaign/1?entry=best');
      await start(1, s.stickers.bothGoals(7, 13));
      await play([[18, 13], [17, 12], [13, 9], [23, 8], [22, 18], [8, 13], [13, 8], [8, 3]]);
      await see(s.campaign.bestChange(14, 8));
      await press(s.review.starDrill);
      await see(s.review.starGoal(7));
      assert.equal((await read()).campaign[1], 2);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'album → 8 to 7 → 14 to 3 + crown → stage 4 goal and stage 3 option');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-550));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of languages) await check(language);
} finally {
  await browser.close();
}
