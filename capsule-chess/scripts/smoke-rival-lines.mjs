// 전체판 로컬 번들에서 20단계까지 확인한다. 체험판은 --demo로 실행한다.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://127.0.0.1:8791/dayainow').replace(/\/$/, '');
const demo = process.argv.includes('--demo');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
  const { see, tap, press } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: out + '/rival-' + name + '-' + language + '.png' });
  const master = demo ? 5 : 20;
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, master) => {
      if (localStorage.getItem('progress:v1')) return;
      const campaign = Object.fromEntries(Array.from({ length: master }, (_, i) => [i + 1, 2]));
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign, pieceSkin: 'fox', skinFirstWins: { fox: 1 },
        rivals: {
          1: { wins: 1, draws: 0, losses: 0, last: 'win', streak: 1, shuffle: false },
          [master]: { wins: 1, draws: 0, losses: 1, last: 'lose', streak: 0, shuffle: false },
        },
      }));
    }, language, master);
    await page.goto(base + '/campaign/' + master);
    await see(s.rivalry.afterLoss[master - 1]);
    await see(s.league.opponents[master - 1]);
    await wait(3200); // 긴 번역도 대사와 출전 기물 타이핑이 끝난 뒤 캡처한다.
    await shot('master-' + master);
    const before = await read();
    await press(s.rivalry.revenge);
    await see(s.campaign.hint);
    await tap(15); await tap(10);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(await read(), before);
    await page.goto(base + '/campaign/1?entry=album');
    await see(s.rivalry.afterWin[0]);
    await wait(1100);
    await shot('sleepy');
    await tap(16); await tap(11);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(await read(), before);
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'master', master, 'revenge → first move, sleepy rematch → first move, save unchanged');
  } catch (error) {
    await shot('line-failure');
    console.error(language, errors, page.url(), await page.evaluate(() => document.body.innerText.slice(-450)));
    throw error;
  } finally {
    await context.close();
  }
}

// 난수 0.01로 섞은 NBQKR 배치에서 반짝 스티커를 얻는 수순.
const shuffleWins = {
  4: [[15, 10], [10, 6], [17, 11], [22, 7]],
  5: [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]],
};

// 공격형은 패배부터 재현한다. 나머지 두 성향은 직전 패배까지 저장한 전적에서 시작한다.
async function checkLevel(language, id, shuffleLine) {
  const shuffle = !!shuffleLine;
  const s = dictionaries[language];
  const style = id === 4 ? 'attack' : id === 3 ? 'trap' : 'guard';
  const line = id === 4 ? [[19, 14], [24, 19], [21, 10], [10, 7]]
    : id === 3 ? [[15, 10], [16, 10], [21, 10], [20, 10], [10, 5], [23, 19], [19, 9]]
    : [[15, 10], [16, 10], [21, 10], [20, 10], [18, 14], [10, 14], [22, 16], [16, 12]];
  const score = id === 3 ? 2 : 1;
  const label = s.rivalry.levelMatch(score);
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, foxOpening } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: out + '/rival-level-' + id + '-' + name + '-' + language + '.png' });
  const checkButtons = async choices => {
    const missing = await page.evaluate(labels => labels.filter(text =>
      ![...document.querySelectorAll('[role="button"]')].some(el => {
        if (el.getAttribute('aria-label') !== text && el.innerText.trim() !== text) return false;
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })), choices);
    assert.deepEqual(missing, []);
  };
  const play = async (moves, hint = s.campaign.hint, hinted = false) => {
    for (const [i, [from, to]] of moves.entries()) {
      await see(s.battle.movesUsed(i));
      // 첫 수의 힌트를 보고 있으면 힌트 버튼은 이미 비활성화되어 있다.
      if (!hinted || i > 0) {
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, hint);
      }
      await tap(from); await tap(to);
    }
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, id, score) => {
      Math.random = () => 0.9;
      const campaign = Object.fromEntries(Array.from({ length: id - 1 }, (_, i) => [i + 1, 2]));
      if (score > 1) campaign[id] = 2;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign, pieceSkin: 'fox', skinFirstWins: {},
        shiny: id === 3 ? { 3: true } : {},
        rivals: id === 4 ? {} : { [id]: { wins: score - 1, losses: score, draws: 1, streak: 0, shuffle: false, last: 'lose' } },
      }));
    }, language, id, score);
    await page.goto(base + '/campaign/' + id + '?entry=skins');
    await see(s.battle.movesUsed(0));
    if (id === 4) {
      await play([...line.slice(0, 3), [10, 1]]);
      await press(s.rivalry.revenge);
    }
    await see(s.rivalry.afterLoss[id - 1]);
    await play(line);
    await see(s.rivalry.levelLines[style]);
    await wait(1250);
    await shot('offer');
    const saved = await read();
    assert.equal(saved.campaign[id], 3);
    assert.deepEqual(saved.rivals[id], { wins: score, losses: score, draws: id === 4 ? 0 : 1, last: 'win', shuffle: false, streak: 1 });
    const choices = [label, id === 5 ? s.shareCard.shareBadge : s.shareCard.share, s.review.winningMove, s.review.finishPuzzle, s.review.open,
      '✦ ' + s.stickers.rematch, s.stickers.back, demo && id === 5 ? s.demo.nextCapsule : s.stickers.next];
    await checkButtons(choices);
    if (id === 5) {
      await press(s.shareCard.shareBadge, true);
      await see(s.shareCard.badgeCount(1, 4));
      await press(s.shareCard.close);
      await see(s.rivalry.levelLines[style]);
    }
    await press(label, true);
    await see(s.rivalry.afterWin[id - 1]);
    await see(s.battle.movesUsed(0));
    await see('1/3');
    assert.deepEqual(await read(), saved);
    await play(line);
    await see(s.rivalry.streak(2));
    await see(s.rivalry.crownPoint);
    const won = await read();
    assert.deepEqual(won.rivals[id], { ...saved.rivals[id], wins: score + 1, streak: 2 });
    for (const key of ['campaign', 'pieceSkin', 'skinFirstWins', 'highlights', 'bestMoves'])
      assert.deepEqual(won[key], saved[key], key);
    assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), label));
    const crown = s.rivalry.crownTry + ' · ' + s.review.sameMatch;
    await wait(1250);
    await shot('crown');
    await checkButtons([crown, '✦ ' + s.stickers.rematch, s.shareCard.share, s.review.open,
      s.stickers.back, demo && id === 5 ? s.demo.nextCapsule : s.stickers.next]);
    assert.equal(await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crownAndShiny), !won.shiny[id]);
    if (shuffle) await page.evaluate(() => { Math.random = () => 0.01; });
    await press(shuffle ? '✦ ' + s.stickers.rematch : crown, true);
    await see(s.battle.movesUsed(0));
    await see('2/3');
    await foxOpening(buildStageBoard(getStage(id), shuffle, () => 0.01).flat());
    assert.deepEqual(await read(), won);
    if (id === 3) {
      await press(s.campaign.hint);
      await see(s.campaign.hintPiece);
      assert.deepEqual(await read(), won);
    }
    await play(shuffleLine ?? line, shuffle ? s.daily.hint : s.campaign.hint, id === 3);
    await see(s.rivalry.crowned);
    await see(s.rivalry.streak(3));
    const crowned = await read();
    assert.deepEqual(crowned.rivals[id], { ...won.rivals[id], wins: score + 2, streak: 3, crowned: true, shuffle });
    assert.deepEqual(crowned.shiny, shuffle ? { ...won.shiny, [id]: true } : won.shiny);
    for (const key of ['campaign', 'pieceSkin', 'skinFirstWins', 'bestMoves'])
      assert.deepEqual(crowned[key], won[key], key);
    assert.ok(!await page.evaluate(text => [...document.querySelectorAll('[role="button"]')]
      .some(el => el.getAttribute('aria-label') === text), crown));
    const shiny = !!crowned.shiny[id];
    const rematch = '✦ ' + s.stickers.rematch;
    await see(s.rivalry.crowns + ' 1/5');
    await see(s.stickers.shiny + (shiny ? ' 1/5' : ' 0/5'));
    await wait(1250);
    await shot(shiny ? 'both' : 'shiny-offer');
    const offers = await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
      .filter(el => el.getAttribute('aria-label') === label || el.innerText.trim() === label)
      .map(el => [...el.querySelectorAll('img')].some(img => img.naturalWidth && decodeURIComponent(img.src).includes('/pieces/crown.'))),
      rematch);
    assert.deepEqual(offers, shuffle ? [] : [!shiny]);
    if (!shiny) {
      await see(s.stickers.shuffleGoal);
      const onward = demo && id === 5 ? s.demo.nextCapsule : s.stickers.next;
      await checkButtons([rematch, onward, s.campaign.retryBest(line.length), s.shareCard.share, s.review.open, s.stickers.back]);
      await page.evaluate(() => { Math.random = () => 0.01; });
      await press(rematch, true);
      await see(s.battle.movesUsed(0));
      await foxOpening(buildStageBoard(getStage(id), true, () => 0.01).flat());
      assert.deepEqual(await read(), crowned);
      await play(shuffleWins[id], s.daily.hint);
      await see(s.stickers.upgraded);
      await see(s.stickers.shiny + ' 1/5');
      await see(s.rivalry.crowns + ' 1/5');
      await wait(1250);
      await shot('shiny-won');
      await checkButtons([onward, '✦ ' + s.stickers.again, s.review.open, s.stickers.back]);
      const upgraded = await read();
      assert.deepEqual(upgraded.rivals[id], { ...crowned.rivals[id], wins: score + 3, streak: 4, shuffle: true });
      assert.deepEqual(upgraded.shiny, { ...crowned.shiny, [id]: true });
      for (const key of ['campaign', 'pieceSkin', 'skinFirstWins', 'bestMoves'])
        assert.deepEqual(upgraded[key], crowned[key], key);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, style, score + ' : ' + score, shiny ? '→ crown with shiny' : '→ league crown → shiny');
  } catch (error) {
    await shot('fail');
    console.error(language, id, errors, await page.evaluate(() => document.body.innerText.slice(-500)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const langs = process.argv.slice(3).filter(arg => !arg.startsWith('--'));
  for (const language of langs.length ? langs : Object.keys(dictionaries)) {
    if (!process.argv.includes('--level')) await check(language);
    else {
      await checkLevel(language, 4);
      if (language === 'ko') {
        await checkLevel(language, 3);
        await checkLevel(language, 4, shuffleWins[4]);
      }
      await checkLevel(language, 5);
    }
  }
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
