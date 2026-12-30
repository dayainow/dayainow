// node --import ./scripts/register-ts.mjs scripts/smoke-badge-album.mjs http://localhost:8081 [ko en ...]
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
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const { see, press, tap, withFixedMoves } = puzzlePage(page);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = async name => {
    await wait(480);
    await page.screenshot({ path: out + '/badge-album-' + name + '-' + language + '.png' });
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const badge = id => [s.league.badgeNames[id - 1], s.league.goldBadge, '★ 15/15'].join(' · ');
  const play = (id, target) => [s.league.opponents[id - 1], s.stickers.rematch, target].join(' · ');
  const actions = () => page.evaluate(() => [...document.querySelectorAll('[role="button"]')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).map(el => el.getAttribute('aria-label') || el.innerText.trim()));
  const open = async (shiny, crowns) => {
    await press(badge(1), true);
    await see(s.shareCard.badgeBrand);
    await see(s.shareCard.shareText);
    // 앨범 뒤쪽에도 같은 합계가 보일 수 있으므로 정사각형 카드 안에서만 검사한다.
    await page.waitForFunction((name, shinyText, crownText, count) => [...document.querySelectorAll('div')].some(el => {
      if (el.offsetWidth !== 300 || el.offsetHeight !== 300 || !el.innerText.includes(name) ||
        !el.innerText.includes(shinyText) || !el.innerText.includes(crownText)) return false;
      const images = [...el.querySelectorAll('img')];
      return images.length >= 7 && images.every(img => img.complete && img.naturalWidth > 0) &&
        images.filter(img => decodeURIComponent(img.src).includes('/pieces/crown.png')).length === count + 1;
    }), { timeout: 12000 }, s.league.badgeNames[0] + ' · ★ 15/15',
    '✦ ' + s.stickers.shiny + ' ' + shiny + '/5', s.rivalry.crowns + ' ' + crowns + '/5', crowns);
  };
  const close = async () => {
    await press(s.shareCard.close);
    await page.waitForFunction(t => !document.body.innerText.includes(t), {}, s.shareCard.badgeBrand);
  };
  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(lang => {
      // 시스템 공유와 클립보드는 모두 가짜 수신기로 바꾼다.
      Object.defineProperty(navigator, 'share', { value: lang === 'ko' ? undefined :
        async ({ text }) => { window.sharedText = text; } });
      Object.defineProperty(navigator, 'clipboard', { value: {
        writeText: async text => { window.sharedText = text; },
      } });
      if (localStorage.getItem('progress:v1')) return;
      const win = streak => ({ wins: streak, draws: 0, losses: 0, streak, last: 'win', shuffle: false });
      localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
        pieceSkin: 'fox', skinFirstWins: { fox: 1 }, bestMoves: { 1: 6, 2: 3 },
        rivals: { 1: win(2), 2: win(2), 3: win(3), 4: win(3), 5: win(4) },
        shiny: { 1: true, 3: true, 5: true },
      }));
    }, language);
    await page.goto(base + '/campaign');
    await see(s.league.goldBadge);
    await shot('list');
    const before = await read();
    await open(3, 3);
    await shot('card');
    const double = play(2, s.rivalry.crownAndShiny);
    const buttons = await actions();
    for (const label of [s.shareCard.shareText, double, s.shareCard.close]) {
      assert.equal(buttons.filter(t => t === label).length, 1, label);
    }
    await press(s.shareCard.shareText);
    if (language === 'ko') await see(s.daily.copied);
    assert.equal(await page.evaluate(() => window.sharedText),
      s.shareCard.badgeBrand + ' · ' + s.league.badgeNames[0] + '\n' +
      s.shareCard.badgeTitle(s.league.goldBadge) + ' ★ 15/15\n✦ ' + s.stickers.shiny + ' 3/5 · 👑 ' + s.rivalry.crowns + ' 3/5');
    await close();
    await press(s.stickers.rematch);
    await open(3, 3);
    assert.deepEqual(await read(), before);
    await withFixedMoves(async () => {
      await press(double, true);
      await see(s.daily.hint);
      await see(s.battle.movesUsed(0));
      assert.equal(page.url(), base + '/campaign/2?entry=album');
      await shot('battle');
      assert.deepEqual(await read(), before);
      const line = [[15, 10], [18, 13], [22, 18], [18, 6]];
      for (const [i, [from, to]] of line.entries()) {
        await see(s.battle.movesUsed(i));
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from);
        await tap(to);
      }
    });
    await see(s.rivalry.crowned);
    await see(s.stickers.upgraded);
    const won = await read();
    assert.deepEqual(won.campaign, before.campaign);
    assert.deepEqual(won.bestMoves, before.bestMoves);
    assert.deepEqual(won.skinFirstWins, before.skinFirstWins);
    assert.equal(won.pieceSkin, 'fox');
    assert.deepEqual(won.shiny, { ...before.shiny, 2: true });
    assert.equal(won.rivals[2].crowned, true);
    await press(s.stickers.back);
    await page.waitForFunction(() => location.pathname === '/campaign');
    await open(4, 4);
    await see(s.rivalry.crownPoint);
    await shot('won');
    assert.ok((await actions()).includes(play(1, s.rivalry.crownPoint)));
    await close();
    assert.deepEqual(await read(), won);

    if (language === 'ko') {
      const reload = async changes => {
        await page.evaluate(data => localStorage.setItem('progress:v1', JSON.stringify(data)), { ...won, ...changes });
        await page.reload();
        await see(s.stickers.album);
      };
      const all = { 1: true, 2: true, 3: true, 4: true, 5: true };
      const allCrowns = { ...won.rivals, 1: won.rivals[2] };
      await reload({ rivals: allCrowns });
      await open(4, 5);
      assert.ok((await actions()).includes(play(4, s.stickers.shuffleGoal)));
      await close();
      await reload({ shiny: all, rivals: { 3: { ...won.rivals[3], wins: 1, streak: 1 } } });
      await open(5, 0);
      assert.ok((await actions()).includes(play(3, s.rivalry.crownRun(2))));
      await shot('streak');
      await close();
      await reload({ shiny: all, rivals: allCrowns });
      await open(5, 5);
      await shot('complete');
      assert.deepEqual(await actions(), [s.shareCard.shareText, s.shareCard.close]);
      await close();
      await reload({ campaign: { ...won.campaign, 1: 2, 6: 3, 7: 3, 8: 3, 9: 3, 10: 3 } });
      await see('★ 14/15');
      const labels = await page.evaluate(() => [...document.querySelectorAll('[role="button"]')].map(el => el.getAttribute('aria-label')));
      assert.ok(!labels.includes(badge(1)));
      assert.equal(labels.includes(badge(2)), process.env.EXPO_PUBLIC_FULL_GAME === '1');
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'album card → share → shuffle → shiny + crown 3/5 to 4/5 → next rival');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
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
