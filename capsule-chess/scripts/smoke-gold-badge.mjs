// node --import ./scripts/register-ts.mjs scripts/smoke-gold-badge.mjs http://localhost:8081 [ko en ...]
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
  const { see, press, tap, withFixedMoves } = puzzlePage(page);
  const s = dictionaries[language];
  const title = s.shareCard.badgeTitle(s.league.goldBadge);
  const last = [s.league.goldBadge, s.league.opponents[1], s.stickers.nextStar(7, 3)].join(' · ');
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async (name, delay = 500) => {
    await wait(delay);
    await page.screenshot({ path: out + '/gold-' + name + '-' + language + '.png' });
  };
  const absent = async label => assert.ok(!await page.evaluate(t => document.body.innerText.includes(t), label), label);
  const play = async (moves = [[17, 12], [23, 5], [5, 0]], hint = s.campaign.hint) => {
    for (const [i, [from, to]] of moves.entries()) {
      await see(s.battle.movesUsed(i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, hint);
      await tap(from);
      await tap(to);
    }
  };
  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(lang => {
      // 공유 창까지 실제로 누르되 외부 공유와 클립보드 쓰기는 하지 않는다.
      Object.defineProperty(navigator, 'share', { value: async ({ text }) => { window.sharedText = text; } });
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox',
        campaign: { 1: 3, 2: 2, 3: 3, 4: 3, 5: 3 }, shiny: { 3: true },
        rivals: { 2: { wins: 2, losses: 0, draws: 0, last: 'win', shuffle: false, streak: 2 } },
      }));
    }, language);
    // 최단 기록이 없는 구버전 저장도 14번째 별에서 바로 이어진다.
    await page.goto(base + '/campaign');
    await see('★ 14/15');
    const before = await read();
    await shot('almost');
    await press(s.stickers.rematch);
    await absent('★ 14/15');
    await press(s.stickers.normal);
    await press(last, true);
    await see(s.stickers.nextStar(7, 3) + '\n' + s.stickers.noHelp);
    assert.equal(page.url(), base + '/campaign/2?entry=gold');
    await shot('start', 1500);
    assert.deepEqual(await read(), before);
    await withFixedMoves(() => play());
    await see(title);
    await see(s.rivalry.crowned);
    await see(s.skins.firstWins);
    await see('★ 15/15');
    await shot('win', 1500);
    const after = await read();
    assert.deepEqual(after.campaign, { ...before.campaign, 2: 3 });
    assert.deepEqual(after.bestMoves, { 2: 3 });
    assert.equal(after.rivals[2].crowned, true);
    assert.equal(after.pieceSkin, 'fox');
    assert.deepEqual(after.skinFirstWins, { fox: 2 });
    assert.deepEqual(after.shiny, before.shiny);
    const buttons = await page.evaluate(() => [...document.querySelectorAll('[role="button"]')].filter(el => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
        el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }).map(el => el.getAttribute('aria-label') || el.innerText.trim()));
    for (const item of [s.stickers.next, '✦ ' + s.stickers.rematch, s.campaign.retryBest(3),
      s.stickers.back, s.shareCard.shareBadge, s.review.open]) {
      assert.equal(buttons.filter(button => button === item).length, 1, item);
    }
    await press(s.shareCard.shareBadge);
    await see(s.shareCard.badgeBrand);
    await see(s.league.badgeNames[0] + ' · ★ 15/15');
    await shot('share');
    await press(s.shareCard.shareText);
    assert.equal(await page.evaluate(() => window.sharedText),
      s.shareCard.badgeBrand + ' · ' + s.league.badgeNames[0] + '\n' + title + ' ★ 15/15');
    await press(s.shareCard.close);
    await see(s.stickers.shuffleGoal);
    assert.deepEqual(await read(), after);
    let saved = after;
    if (language === 'ko') {
      // 받은 금배지는 그대로 두고, 같은 상대와 배치를 섞어 반짝 스티커를 얻는다.
      await withFixedMoves(async () => {
        await press('✦ ' + s.stickers.rematch);
        await see(s.battle.movesUsed(0));
        assert.deepEqual(await read(), after);
        await play([[15, 10], [18, 13], [22, 18], [18, 6]], s.daily.hint);
      });
      await see(s.stickers.upgraded);
      await absent(title);
      saved = await read();
      assert.deepEqual(saved.shiny, { ...after.shiny, 2: true });
      assert.deepEqual(saved.campaign, after.campaign);
      assert.deepEqual(saved.bestMoves, after.bestMoves);
      assert.equal(saved.rivals[2].wins, 4);
      await shot('shiny', 1250);
    }
    await press(s.stickers.back);
    await page.waitForFunction(path => location.pathname === path, {}, new URL(base + '/campaign').pathname);
    await page.reload();
    await see(s.league.goldBadge);
    await see('★ 15/15');
    await absent('★ 14/15');
    await shot('album');
    assert.deepEqual(await read(), saved);
    if (language === 'ko') {
      await page.goto(base);
      const badge = await page.waitForFunction(name => [...document.querySelectorAll('[aria-label]')].find(el =>
        el.getAttribute('aria-label') === name), { timeout: 12000 }, s.league.badgeNames[0] + ' · ' + s.league.goldBadge);
      await badge.evaluate(el => el.scrollIntoView({ block: 'center' }));
      await shot('home');
      // 지난 링크를 다시 열어도 중복 획득하지 않는다. 동률은 일반 승리 화면으로 돌아간다.
      await page.goto(base + '/campaign/2?entry=gold');
      await see('★ 15/15');
      assert.equal(page.url(), base + '/campaign');
      await page.goto(base + '/campaign/2?entry=best');
      await see(s.campaign.retryBest(3) + '\n' + s.stickers.noHelp);
      await withFixedMoves(() => play());
      await see(s.shareCard.share);
      await absent(title);
      await absent(s.shareCard.shareBadge);
      await shot('replay');
      assert.deepEqual((await read()).campaign, after.campaign);
      assert.equal((await read()).rivals[2].wins, 5);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, '14/15 → legacy win, crown, skin medal, gold → share preview → album');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-480));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries)) await check(language);
} finally {
  await browser.close();
}
