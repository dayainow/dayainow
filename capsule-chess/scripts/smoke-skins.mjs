// node --import ./scripts/register-ts.mjs scripts/smoke-skins.mjs http://localhost:8081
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

async function run(language) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const s = dictionaries[language];
  const t = s.skins;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport(language === 'ko' ? { width: 390, height: 844 } : { width: 320, height: 568 });
  await page.evaluateOnNewDocument(lang => {
    if (!localStorage.getItem('progress:v1')) {
      localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 2: 2, 3: 1, 4: 1 },
      }));
    }
    Math.random = () => 0.01;
  }, language);
  const { see, click, tap, press } = puzzlePage(page);
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(450);
    await page.screenshot({ path: out + '/' + name + '-' + language + '.png' });
  };
  const pick = async text => {
    const button = await page.waitForSelector('[role="button"][aria-label="' + text + '"]', { timeout: 6000 });
    await button.click();
  };
  const assertSet = async (id, count = 20) => {
    await page.waitForFunction((id, count) => {
      const board = [...document.querySelectorAll('div')].find(el =>
        el.getBoundingClientRect().width > 0 && getComputedStyle(el).borderTopWidth === '4px' &&
        el.querySelectorAll('div[tabindex="0"]').length === 25);
      const pieces = [...(board?.querySelectorAll('img') ?? [])];
      return pieces.length === count && pieces.every(img => img.complete && img.naturalWidth > 0 &&
        decodeURIComponent(img.src).includes('/pieces/' + id + '/'));
    }, { timeout: 8000 }, id, count);
  };
  const play = async moves => {
    await wait(500);
    for (const [i, [from, to]] of moves.entries()) {
      if (i) {
        await see(s.battle.movesUsed(i));
        await page.waitForFunction(labels => [...document.querySelectorAll('[role="button"]')].some(
          el => labels.includes(el.innerText.trim()) && el.getAttribute('aria-disabled') !== 'true'),
        { timeout: 12000 }, [s.campaign.hint, s.daily.hint]);
      }
      await tap(from); await tap(to);
    }
  };
  try {
    await page.goto(base + '/skins');
    await see(t.names.classic);
    await pick(t.names.grove);
    await see(t.locked);
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(t.use));
    await shot('locked');
    await pick(t.names.stellar);
    await see(t.use);
    await pick(s.pieces.Q);
    await shot('stellar');
    await click(t.board + ' ›');
    await see(t.pieces + ' ›');
    await shot('wardrobe-board');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await click(t.use);
    await see(s.themes.inUse);
    assert.equal((await read()).pieceSkin, 'stellar');
    if (language === 'ko') {
      await press(t.play);
      await see(s.campaign.hint);
      await assertSet('stellar');
      await shot('knights');
      // 먼저 5단계에서 패배한 뒤 앨범으로 나가서 같은 라이벌에게 설욕한다.
      await page.evaluate(() => { Math.random = () => 0.9; });
      await play([[15, 10], [16, 11], [22, 16], [23, 22]]);
      await see(s.rivalry.revenge);
      assert.equal((await read()).rivals[5].losses, 1);
      assert.deepEqual((await read()).skinFirstWins, {});
      await shot('lost');
      await click(s.campaign.list);
      await see(s.stickers.rule);
      await shot('rivalry');
      await page.evaluate(() => { Math.random = () => 0.01; });
      await click(s.league.opponents[4] + '\n' + s.rivalry.score(0, 0, 1) + '\n' + s.rivalry.revenge + ' ›');
      await see(s.rivalry.afterLoss[4]);
      await wait(1200);
      await shot('grudge');
      await click(s.rivalry.revenge);
      await see(s.campaign.hint);
      await play([[16, 11], [11, 7], [21, 12], [7, 3]]);
      await see(s.evolution.continue);
      await click(s.evolution.continue);
      await see(s.rivalry.comeback);
      await shot('comeback');
      assert.equal((await read()).rivals[5].wins, 1);
      assert.deepEqual((await read()).skinFirstWins, { stellar: 5 });
      await page.goto(base + '/campaign/1?entry=album');
      await see(s.daily.hint);
      await play([[16, 11], [11, 5], [5, 0]]);
      await see(s.evolution.continue);
      await click(s.evolution.continue);
      await see(t.unlocked);
      await press('✦ ' + t.unlocked + ' ›');
      await see(t.use);
      await shot('grove');
      await press(t.use);
      await see(s.themes.inUse);
      const equipped = await read();
      assert.equal(equipped.pieceSkin, 'grove');
      assert.deepEqual(equipped.skinFirstWins, { stellar: 5 });
      assert.deepEqual(equipped.shiny, { 1: true });
      // 첫 승 도전과 하단 셔플 버튼은 서로 다른 상대를 추천한다.
      await see(t.medalChallenge(s.league.opponents[1]));
      await see(s.league.nextOpponent(s.league.opponents[2]));
      await shot('grove-ready');
      await press('✦ ' + s.stickers.rematch);
      await see(s.daily.hint);
      assert.equal(page.url(), base + '/campaign/3?entry=album');
      await assertSet('grove', 18);
      await shot('forest');
      await tap(15); await tap(10);
      await see(s.battle.movesUsed(1));
      assert.deepEqual(await read(), equipped);
      await page.goto(base + '/settings');
      await see(t.names.grove);
      const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
      if (base.endsWith(':8081')) assert.equal(sample, null);
      if (base.endsWith(':8082')) {
        assert.equal(sample.revengeMoves, 1);
        assert.equal(sample.comebackWins, 1);
        assert.deepEqual(sample.skins.stellar, { previews: 1, trials: 0, equips: 1, games: 3 });
        assert.deepEqual(sample.skins.grove, { previews: 2, trials: 0, equips: 1, games: 1 });
      }
      await click(s.settings.resetProgress);
      await click(s.settings.resetConfirm);
      await see(s.settings.resetDone);
      await see(t.names.classic);
      assert.equal(await read(), null);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'preview, lock, equip', language === 'ko' ? '→ loss → comeback → shiny → equip → reset' : '');
  } catch (error) {
    await shot('skins-fail');
    console.error(language, page.url(), (await page.evaluate(() => document.body.innerText)).slice(-550));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const lang of process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(dictionaries)) await run(lang);
} finally {
  await browser.close();
}
