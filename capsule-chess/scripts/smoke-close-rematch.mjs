// node --import ./scripts/register-ts.mjs scripts/smoke-close-rematch.mjs http://localhost:8081 [--drill] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function check(language, drill = false, shuffle = true) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press, withFixedMoves, foxOpening } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const prefix = drill ? shuffle ? 'record-shuffle' : 'record-normal' : 'close';
  const shot = name => page.screenshot({ path: out + '/' + prefix + '-' + name + '-' + language + '.png' });
  const best = drill ? 6 : 5;
  const target = best - 1;
  const line = !shuffle ? [[17, 12], [23, 11], [11, 7], [7, 2], [2, 1], [1, 2]]
    : [[15, 10], [17, 12], [16, 10], [21, 9], ...(drill ? [[20, 11]] : []), [10, 6]];
  const mate = shuffle ? [10, 6] : [12, 8];
  const play = async (moves, record = best) => {
    for (const [i, [from, to]] of moves.entries()) {
      const cue = i === record - 2 ? 'beat' : i === record - 1 ? 'match' : null;
      await see(cue ? s.battle.recordGoal[cue] + ' ' + i + ' / ' + (i + 1) : s.battle.movesUsed(i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'),
        { timeout: 12000 }, shuffle ? s.daily.hint : s.campaign.hint);
      if (cue && !shuffle) {
        const label = [s.side.w, s.battle.recordGoal[cue], s.battle.movesUsed(i) + ' / ' + (i + 1)].join(' · ');
        const fits = await page.evaluate(label => {
          const badge = [...document.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === label);
          const row = badge?.parentElement;
          return row && row.scrollWidth <= row.clientWidth && row.getBoundingClientRect().right <= innerWidth;
        }, label);
        assert.ok(fits, 'Record and star goals must fit together');
        await shot('pace-' + cue);
      }
      await tap(from); await tap(to);
    }
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, shuffle, best) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 },
        shiny: { 5: true }, bestMoves: { 5: shuffle ? 8 : best }, skinFirstWins: { fox: 5 },
        highlights: [shuffle ? { stageId: 5, shuffle, position: '.bk.rpqppBPnP.....PPN.QKR', from: 10, to: 6,
          openingOrder: 'NBQKR', setupBest: best } : { stageId: 5, shuffle, position: 'r.bqkppPppn.N..P.PPPR.BQK', from: 7, to: 3 }],
      }));
    }, language, shuffle, best);
    await page.goto(base + '/highlights', { timeout: 60000 });
    await press([s.review.myPuzzles, 1, s.league.opponents[4], s.campaign.stage(5),
      shuffle ? s.stickers.rematch : s.stickers.normal].join(' · '), true);
    await see(shuffle ? '0/2' : s.daily.mateIn(1));
    await tap(shuffle ? 10 : 7); await tap(shuffle ? 6 : 3);
    await press(s.league.opponents[4] + ' · ' + (shuffle ? s.review.sameMatch : s.stickers.next), true);
    await see(s.campaign.beatBest(best, target));
    await withFixedMoves(async () => {
      await play(line);
      await see(s.campaign.tiedBest(best));
      await see(s.campaign.oneAway);
    });
    await new Promise(resolve => setTimeout(resolve, 1000));
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.review.practicedWin));
    await shot('retry');
    const saved = await read();
    assert.equal(saved.highlights[0].setupBest, shuffle ? best : undefined);
    assert.equal(saved.bestMoves[5], shuffle ? 8 : best);
    assert.equal(saved.rivals[5].wins, 1);
    if (drill) {
      await press(s.review.starDrill, true);
      await see(s.review.starGoal(target));
      await see(s.rivalry.practice);
      await new Promise(resolve => setTimeout(resolve, 500));
      await shot('practice');
      if (language === 'ko') {
        await tap(line[4][0]); await tap(line[4][1]);
        await see(s.review.drillMiss);
        await press(s.review.drillAgain);
        await press(s.daily.hint);
        await see(s.campaign.hintPiece);
      }
      await tap(mate[0]); await tap(mate[1]);
      await see(s.review.starSolved);
      await press(s.review.legendPlayed, true);
      await see(s.review.starPlayed);
      await press(s.review.legendBest, true);
      await see(s.review.starSolved);
      await shot('solved');
      assert.deepEqual(await read(), saved);
    } else assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.review.starDrill));
    await press(s.campaign.oneCloser(target));
    await see(s.battle.movesUsed(0) + ' / ' + target);
    await foxOpening(buildStageBoard(getStage(5), shuffle, () => 0.01).flat());
    assert.deepEqual(await read(), saved);
    if (drill) {
      await withFixedMoves(() => play([...line.slice(0, 4), mate]));
      await see(s.campaign.bestChange(best, target));
      await see(s.review.practicedWin);
      await new Promise(resolve => setTimeout(resolve, 1300));
      await shot('practiced');
      const improved = await read();
      assert.equal(improved.rivals[5].wins, 2);
      assert.equal(improved.highlights[0].setupBest, shuffle ? target : undefined);
      assert.equal(improved.bestMoves[5], shuffle ? 8 : target);
      assert.equal(improved.highlights[0].practiced, true);
      assert.equal(improved.highlights.length, shuffle ? 1 : 2);
      assert.deepEqual(improved.highlights[0].found, shuffle ? ['a3b4'] : undefined);
      if (!shuffle) assert.deepEqual(improved.highlights[1], saved.highlights[0]);
      await press(s.review.practicedWin, true);
      await see(s.review.winningMove);
      await see(shuffle ? 'a3 → b4' : 'c3 → d4');
      await press(s.tactics.before);
      await press(s.tactics.after);
      await new Promise(resolve => setTimeout(resolve, 550));
      await shot('replay');
      await press(s.review.close);
      await see(s.review.practicedWin);
      assert.deepEqual(await read(), improved, 'Watching the practiced finish must not change progress');
      await see(s.rivalry.crownPoint);
      await press(s.rivalry.crownTry + ' · ' + s.review.sameMatch, true);
      await see(s.battle.movesUsed(0) + ' / 4');
      await foxOpening(buildStageBoard(getStage(5), shuffle, () => 0.01).flat());
      assert.deepEqual(await read(), improved, 'Starting the crown match should not award it');
      await page.goto(base + '/highlights');
      await see(s.review.savedWins(12));
      const detail = [1, s.league.opponents[4], s.campaign.stage(5), shuffle ? s.stickers.rematch : s.stickers.normal];
      const replayLabel = [s.review.practicedWin, ...detail].join(' · ');
      await see(s.review.practicedWin);
      await new Promise(resolve => setTimeout(resolve, 500));
      await shot('saved');
      await press(replayLabel, true);
      await see(s.review.winningMove);
      await see(shuffle ? 'a3 → b4' : 'c3 → d4');
      await press(s.review.close);
      await press([s.review.myPuzzles, ...detail].join(' · '), true);
      await see(shuffle ? s.daily.mateIn(1) + ' · 1/2' : s.daily.mateIn(1));
      assert.deepEqual(await read(), improved, 'Replaying a saved move must not solve the puzzle');
      await tap(12); await tap(shuffle ? 6 : 8);
      await see(s.daily.solved);
      await press(s.review.close);
      await page.reload();
      await press(replayLabel, true);
      await see(shuffle ? 'a3 → b4' : 'c3 → d4');
      const replayed = await read();
      assert.equal(replayed.highlights[0].practiced, true);
      assert.deepEqual(replayed.highlights[0].found, shuffle ? ['a3b4', 'c3b4'] : ['c3d4']);
      assert.deepEqual({ ...replayed, highlights: improved.highlights }, improved);
      await press(s.review.close);
      await press([s.review.pin, ...detail].join(' · '), true);
      const goal = s.campaign.beatBest(5, 4);
      await see(goal);
      await see(s.rivalry.crownPoint);
      await new Promise(resolve => setTimeout(resolve, 450));
      await shot('pinned-match');
      await press([shuffle ? s.review.sameMatch : s.stickers.next, ...detail, goal].join(' · '), true);
      await see(s.battle.movesUsed(0) + ' / 4');
      await foxOpening(buildStageBoard(getStage(5), shuffle, () => 0.01).flat());
      replayed.highlights[0].pinned = true;
      assert.deepEqual(await read(), replayed);
      await withFixedMoves(() => play([...line.slice(0, 4), mate], target));
      await see(s.rivalry.crowned);
      await new Promise(resolve => setTimeout(resolve, 800));
      await shot('crowned');
      const crowned = await read();
      assert.equal(crowned.rivals[5].streak, 3);
      assert.equal(crowned.rivals[5].crowned, true);
      assert.deepEqual(crowned.highlights, replayed.highlights);
      assert.deepEqual(crowned.bestMoves, replayed.bestMoves);
      await page.goto(base + '/highlights');
      await see(s.rivalry.streak(3));
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.rivalry.crownPoint));
      await shot('crown-saved');
    } else if (language === 'ko') {
      // 2연승과 한 수 차가 겹쳐도 기록 재도전 하나로 같은 배치를 불러온다.
      await withFixedMoves(() => play(line));
      await see(s.rivalry.crownPoint);
      await see(s.campaign.oneCloser(target));
      await new Promise(resolve => setTimeout(resolve, 1300));
      await shot('crown-retry');
      const second = await read();
      assert.equal(second.rivals[5].streak, 2);
      assert.equal(second.rivals[5].crowned, undefined);
      await press(s.campaign.oneCloser(target), true);
      await see(s.battle.movesUsed(0) + ' / ' + target);
      await foxOpening(buildStageBoard(getStage(5), true, () => 0.01).flat());
      assert.deepEqual(await read(), second);
    } else {
      await tap(15); await tap(10);
      await see(s.battle.movesUsed(1) + ' / ' + target);
      assert.deepEqual(await read(), saved);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, prefix, best, '→', target, drill ? 'practice → replay → same setup → pinned rematch → crown' : 'direct retry');
  } catch (error) {
    await shot('failure');
    console.error(page.url(), errors, await page.evaluate(() => document.body.innerText.slice(-360)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const drill = process.argv.includes('--drill');
  const selected = process.argv.slice(3).filter(arg => arg !== '--drill');
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (const language of languages) await check(language, drill);
  if (drill) for (const language of ['ko', 'fr']) {
    if (languages.includes(language)) await check(language, true, false);
  }
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
