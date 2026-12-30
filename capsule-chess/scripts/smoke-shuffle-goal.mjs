// node --import ./scripts/register-ts.mjs scripts/smoke-shuffle-goal.mjs http://localhost:8081 [ko en ...]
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
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(1550);
    await page.screenshot({ path: out + '/shuffle-goal-' + name + '-' + language + '.png' });
  };
  const metrics = async (next, same, games) => {
    const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
    if (process.env.EXPO_PUBLIC_PLAYTEST === '1') assert.ok(sample, 'Playtest metrics unavailable');
    if (!sample) return;
    assert.equal(sample.nextMoves, next);
    assert.equal(sample.shuffleMoves, same);
    assert.equal(sample.retryMoves, 0);
    assert.equal(sample.skins.fox.games, games);
  };
  const target = goal => [s.league.opponents[0], s.stickers.rematch, goal].join(' · ');
  const buttons = () => page.evaluate(() => [...document.querySelectorAll('[role="button"]')].filter(el => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
      el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).map(el => el.getAttribute('aria-label') || el.innerText.trim()));
  const win = async (id, goal, moves, previous, games) => {
    await withFixedMoves(async () => {
      if (goal) await press(target(goal), true);
      else await press([s.league.opponents[1], s.stickers.rematch, s.rivalry.crownAndShiny].join(' · '), true);
      await see(s.daily.hint);
      await see(s.battle.movesUsed(0));
      await see(goal ?? s.rivalry.crownAndShiny);
      assert.equal(page.url(), base + '/campaign/' + id + '?entry=' + (goal ? 'album-next' : 'album'));
      await metrics(games === 2 ? 1 : 0, 0, games);
      assert.deepEqual(await read(), previous);
      for (const [i, [from, to]] of moves.entries()) {
        await see(s.battle.movesUsed(i));
        await page.waitForFunction(t => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === t && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
        await tap(from);
        await tap(to);
      }
    });
    if (id === 1) await press(s.evolution.continue);
    await see(s.review.open);
    const after = await read();
    for (const key of ['pieceSkin', 'campaign', 'bestMoves']) assert.deepEqual(after[key], previous[key], key);
    assert.equal(after.skinFirstWins.fox, 2);
    assert.equal(after.rivals[id].streak, previous.rivals[id].streak + 1);
    assert.equal(after.rivals[id].shuffle, true);
    assert.equal(after.shiny[id], true);
    return after;
  };

  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument(lang => {
      // 외부 전송 없이 웹 공유, 복사, 공유 취소 후 재시도를 검사한다.
      const receive = async text => {
        if (lang === 'en' && !window.cancelled) {
          window.cancelled = true;
          throw new DOMException('Cancelled', 'AbortError');
        }
        window.sharedText = text;
      };
      Object.defineProperty(navigator, 'share', { value: lang === 'ko' ? undefined : ({ text }) => receive(text) });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: receive } });
      if (localStorage.getItem('progress:v1')) return;
      const win = streak => ({ wins: streak, draws: 0, losses: 0, streak, last: 'win', shuffle: false });
      localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
        pieceSkin: 'fox', bestMoves: { 1: 6, 2: 3 }, achievements: { first_evolution: '2026-01-01' },
        rivals: { 1: win(1), 2: win(2), 3: win(3), 4: win(3), 5: win(4) },
        shiny: { 3: true, 4: true, 5: true },
      }));
    }, language);
    await page.goto(base + '/campaign');
    const badge = [s.league.badgeNames[0], s.league.goldBadge, '★ 15/15'].join(' · ');
    await press(badge, true);
    await see(s.shareCard.badgeBrand);
    const first = await win(2, null, [[15, 10], [18, 13], [22, 18], [18, 6]], await read(), 0);
    await see(s.rivalry.crowned);
    await see(s.stickers.upgraded);
    await see(s.stickers.shiny + ' 4/5');
    await see(s.rivalry.crowns + ' 4/5');
    await see(s.stickers.normal + ' · ' + s.league.opponents[2]);
    await shot('next');
    const choices = await buttons();
    assert.ok(!choices.includes(s.shareCard.viewCollection));
    for (const label of [target(s.stickers.shuffleGoal), s.stickers.next, s.review.open, s.stickers.back,
      '✦ ' + s.league.opponents[1] + ' · ' + s.stickers.again]) {
      assert.equal(choices.filter(t => t === label).length, 1, label);
    }

    const line = [[16, 11], [11, 5], [5, 0]];
    const second = await win(1, s.stickers.shuffleGoal, line, first, 1);
    await see(s.stickers.shiny + ' 5/5');
    await see(s.rivalry.crowns + ' 4/5');
    await shot('same');
    const same = await buttons();
    assert.ok(!same.includes(s.shareCard.viewCollection));
    assert.deepEqual(same.filter(t => t.includes(s.stickers.rematch) || t.includes(s.stickers.again)),
      [target(s.rivalry.crownPoint)]);
    const last = await win(1, s.rivalry.crownPoint, line, second, 2);
    await see(s.rivalry.crowned);
    await see(s.stickers.shiny + ' 5/5');
    await see(s.rivalry.crowns + ' 5/5');
    await shot('complete');
    const finished = await buttons();
    assert.ok(finished.includes('✦ ' + s.stickers.again));
    assert.ok(!finished.some(label => label.includes(s.stickers.rematch)));
    assert.equal(last.rivals[1].crowned, true);
    await metrics(1, 1, 3);
    const c = s.shareCard;
    assert.equal(finished.filter(label => label === c.viewCollection).length, 1);
    await press(c.viewCollection, true);
    await see(c.collectionComplete);
    await page.waitForFunction((title, name, shiny, crowns) => [...document.querySelectorAll('div')].some(el => {
      if (el.offsetWidth !== 300 || el.offsetHeight !== 300 ||
        ![title, name, shiny, crowns].every(text => el.innerText.includes(text))) return false;
      const images = [...el.querySelectorAll('img')];
      return images.every(img => img.complete && img.naturalWidth > 0) &&
        images.filter(img => decodeURIComponent(img.src).includes('/pieces/crown.png')).length === 6 &&
        images.filter(img => decodeURIComponent(img.src).includes('/pieces/fox/')).length === 6;
    }), { timeout: 12000 }, c.collectionComplete, s.league.badgeNames[0] + ' · ★ 15/15',
    '✦ ' + s.stickers.shiny + ' 5/5', s.rivalry.crowns + ' 5/5');
    await shot('card');
    assert.deepEqual(await buttons(), [c.shareText, c.close]);
    assert.equal(await page.evaluate(() => !!window.sharedText || !!window.cancelled), false);
    if (language === 'en') {
      await press(c.shareText);
      await page.waitForFunction(() => window.cancelled);
      assert.deepEqual(await buttons(), [c.shareText, c.close]);
    }
    await press(c.shareText);
    if (language === 'ko') await see(s.daily.copied);
    await page.waitForFunction(() => !!window.sharedText);
    assert.equal(await page.evaluate(() => window.sharedText),
      c.badgeBrand + ' · ' + s.league.badgeNames[0] + '\n' + c.badgeTitle(s.league.goldBadge) + ' ★ 15/15\n✦ ' +
      s.stickers.shiny + ' 5/5 · 👑 ' + s.rivalry.crowns + ' 5/5\n' + c.collectionComplete);
    await press(c.close);
    await see(c.viewCollection);
    assert.deepEqual(await buttons(), finished);
    assert.deepEqual(await read(), last);
    await metrics(1, 1, 3);
    await press(s.stickers.back);
    await page.waitForFunction(() => location.pathname === '/campaign');
    await press(badge, true);
    await see(s.shareCard.badgeBrand);
    await see(c.collectionComplete);
    assert.deepEqual(await buttons(), [s.shareCard.shareText, s.shareCard.close]);
    assert.deepEqual(await read(), last);
    if (language === 'ko') {
      await page.goto(base + '/campaign/1?entry=album-next');
      await page.waitForFunction(() => location.pathname === '/campaign');
      await see(s.stickers.album);
      await metrics(1, 1, 3);
      assert.deepEqual(await read(), last);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, '2 → 1 → same opponent → full set → card → share → result → album');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-470));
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
