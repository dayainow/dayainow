// node --import ./scripts/register-ts.mjs scripts/smoke-highlights.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { findMatingMoves } from '../src/engine/mateSolver.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { decodeBoard } from '../src/puzzles/codec.ts';
import { HIGHLIGHT_LIMIT, PIN_LIMIT, saveHighlight } from '../src/puzzles/highlights.ts';
import practice from '../src/puzzles/practice.json' with { type: 'json' };
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const full = process.env.EXPO_PUBLIC_FULL_GAME === '1';

async function check(language) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, foxOpening, withFixedMoves } = puzzlePage(page, { touch: true });
  const match = action => s.league.opponents[4] + ' · ' + action;
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await new Promise(resolve => setTimeout(resolve, 450));
    await page.screenshot({ path: out + '/highlights-' + name + '-' + language + '.png' });
  };
  const label = s.review.myPuzzles + ' · ' + (full ? 3 : 2);
  const card = (n, shuffle) => [s.review.myPuzzles, n, s.league.opponents[4], s.campaign.stage(5),
    shuffle ? s.stickers.rematch : s.stickers.normal].join(' · ');
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, full) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', campaign: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3, 9: 2 },
        bestMoves: { 5: 8 }, practice: { 1: { attempts: 2, hints: 1 } }, highlights: [
          { stageId: 5, shuffle: false, position: 'r.bqkppPppn.N..P.PPPR.BQK', from: 7, to: 3 },
          { stageId: 5, shuffle: true, position: '.bk.rpqppBPnP.....PPN.QKR', from: 10, to: 6,
            ...(full ? { openingOrder: 'NBQKR', setupBest: 6 } : {}) },
          { stageId: 9, shuffle: true, position: 'r.bqkppPppPQ....P.PPNRB.K', from: 7, to: 3 },
        ],
      }));
    }, language, full);
    await page.goto(base + '/practice', { timeout: 60000 });
    await see(label);
    await shot('practice');
    const saved = await read();
    await press(label, true);
    await see(s.review.savedWins(HIGHLIGHT_LIMIT));
    await shot('list');
    await press(card(1, false), true);
    await see(s.daily.mateIn(1));
    assert.ok(!await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
      .some(el => el.getAttribute('aria-label') === label), match(s.stickers.next)));
    await tap(7); await tap(3);
    await see('c4 → d5');
    await shot('next');
    await press(s.practice.next);
    await see('0/2');
    await tap(12); await tap(6);
    await see('c3 → b4');
    await press(s.review.close);
    const resume = s.daily.resume + ' · 1/2';
    const done = '✓ ' + s.practice.retry;
    await see(resume);
    await see(done);
    await page.reload();
    await see(resume);
    await see(done);
    await shot('resume');
    const partial = await read();
    assert.deepEqual(partial.highlights[0].found, ['c4d5']);
    assert.deepEqual(partial.highlights[1].found, ['c3b4']);
    const pinLabel = (action, n, shuffle = true) => card(n, shuffle).replace(s.review.myPuzzles, action);
    await see(s.review.pinTip(PIN_LIMIT));
    await press(pinLabel(s.review.pin, 1, false), true);
    const goal = s.campaign.beatBest(8, 7);
    await see(goal);
    await shot('quick-normal');
    await press(pinLabel(s.stickers.next, 1, false) + ' · ' + goal, true);
    await see(s.battle.movesUsed(0) + ' / 7');
    await foxOpening(buildStageBoard(getStage(5), false).flat());
    await tap(15); await tap(10);
    await see(s.battle.movesUsed(1) + ' / 7');
    await page.goBack();
    await press(pinLabel(s.review.unpin, 1, false), true);
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem('progress:v1')).highlights[0].pinned);
    assert.deepEqual(await read(), partial);
    await press(pinLabel(s.review.pin, 2), true);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('progress:v1')).highlights[1].pinned === true);
    await page.reload();
    await see(resume);
    await shot('pinned');
    const quick = full ? pinLabel(s.review.sameMatch, 1) + ' · ' + s.campaign.beatBest(6, 5)
      : pinLabel(s.review.freshMatch, 1);
    await press(quick, true);
    await see(s.stickers.rematch);
    await see(s.battle.movesUsed(0));
    if (full) {
      await see(s.battle.movesUsed(0) + ' / 5');
      await foxOpening(buildStageBoard(getStage(5), true, () => 0.01).flat());
    } else {
      assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), s.battle.movesUsed(0) + ' / '));
    }
    await page.goBack();
    await see(resume);
    await press(card(1, true), true);
    await see(s.daily.mateIn(1) + ' · 1/2');
    await tap(12); await tap(6);
    await see(s.review.alreadyFound);
    await press(s.daily.hint);
    await see(s.daily.hintShown);
    await page.waitForFunction(() => [...document.querySelectorAll('div')].some(el => {
      const cells = el.querySelectorAll('div[tabindex="0"]');
      if (cells.length !== 25 || getComputedStyle(cells[10]).borderTopWidth !== '4px') return false;
      const r = cells[10].getBoundingClientRect();
      return cells[10].contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), { timeout: 5000 });
    await shot('remaining');
    const pinned = structuredClone(partial);
    pinned.highlights[1].pinned = true;
    assert.deepEqual(await read(), pinned);
    await tap(10); await tap(6);
    await see('2/2');
    await see(full ? s.practice.next : s.practice.retry);
    if (full) {
      await press(s.practice.next);
      await tap(7); await tap(3);
      await see('c4 → d5');
      await see(s.practice.retry);
    }
    await press(s.review.close);
    await page.reload();
    await see(done);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), resume));
    await shot('completed');
    await press(pinLabel(s.review.unpin, 1), true);
    await page.waitForFunction(() => !JSON.parse(localStorage.getItem('progress:v1')).highlights[1].pinned);
    await page.reload();
    await see(done);
    await press(card(2, true), true);
    await see('0/2');
    await tap(10); await tap(6);
    await see(s.daily.solved);
    await press(s.review.watchWin);
    await see('a3 → b4');
    await press(s.review.close);
    await page.waitForFunction(label => {
      const button = [...document.querySelectorAll('[role="button"]')].find(el => el.innerText.trim() === label);
      if (!button) return false;
      button.scrollIntoView({ block: 'nearest' });
      return true;
    }, { timeout: 7000 }, s.league.title);
    await press(s.league.title);
    await page.waitForFunction(path => location.pathname === path, {}, new URL(base + '/campaign').pathname);
    await see(label);
    await shot('league');
    await press(label, true);
    await see(s.review.savedWins(HIGHLIGHT_LIMIT));
    await see(done);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), resume));
    const after = await read();
    assert.deepEqual(after.highlights[0].found, ['c4d5']);
    assert.deepEqual([...after.highlights[1].found].sort(), ['a3b4', 'c3b4']);
    assert.deepEqual(after.highlights[2].found, full ? ['c4d5'] : undefined);
    const plain = after.highlights.map(({ found, ...item }) => item);
    assert.deepEqual({ ...after, highlights: plain }, saved);
    for (const shuffle of [false, true]) {
      await press(card(shuffle ? 2 : 1, shuffle), true);
      await see(shuffle ? '0/2' : s.daily.mateIn(1));
      await tap(shuffle ? 10 : 7); await tap(shuffle ? 6 : 3);
      await see(s.daily.solved);
      if (shuffle) await shot(full ? 'rematch' : 'legacy');
      await press(match(!shuffle ? s.stickers.next : full ? s.review.sameMatch : s.review.freshMatch), true);
      await see(s.battle.movesUsed(0));
      assert.equal(new URL(page.url()).searchParams.get('entry'), 'highlight');
      const best = shuffle ? full ? 6 : null : 8;
      if (best) {
        await see(s.campaign.beatBest(best, best - 1));
        // 대사 상자는 레이아웃용 투명 글자를 먼저 넣는다. 실제 애니메이션까지 기다린다.
        await page.waitForFunction(end => [...document.querySelectorAll('div')].some(el =>
          el.innerText?.endsWith(end) && getComputedStyle(el).opacity === '1' && !el.children.length &&
          el.getBoundingClientRect().bottom <= innerHeight), { timeout: 7000 }, s.stickers.noHelp);
        await see(s.battle.movesUsed(0) + ' / ' + (best - 1));
      } else {
        assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), s.battle.movesUsed(0) + ' / '));
      }
      if (shuffle) {
        await see(s.stickers.rematch);
        if (full) {
          await foxOpening(buildStageBoard(getStage(5), true, () => 0.01).flat());
          await shot('shuffle-goal');
        }
      } else {
        await see(s.battle.goal(3, 11));
        await foxOpening(buildStageBoard(getStage(5), false).flat());
        await shot('normal-match');
      }
      await tap(15); await tap(10);
      await see(s.battle.movesUsed(1));
      if (best) await see(s.battle.movesUsed(1) + ' / ' + (best - 1));
      assert.deepEqual(await read(), after);
      await page.goBack();
      await see(done);
    }
    await page.goto(base + '/campaign/5?entry=highlight&position=missing');
    await page.waitForFunction(path => location.pathname === path, {}, new URL(base + '/highlights').pathname);
    await see(done);
    assert.deepEqual(await read(), after);
    if (full) {
      await press(card(2, true), true);
      await see('0/2');
      await tap(10); await tap(6);
      await press(match(s.review.sameMatch), true);
      await see(s.campaign.beatBest(6, 5));
      await withFixedMoves(async () => {
        for (const [i, [from, to]] of [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]].entries()) {
          await see(i === 4 ? s.battle.recordGoal.beat + ' 4 / 5' : s.battle.movesUsed(i) + ' / 5');
          await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
            el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), {}, s.daily.hint);
          await tap(from); await tap(to);
        }
        await see(s.campaign.bestChange(6, 5));
        await see(s.campaign.movesSaved(1));
      });
      await shot('faster');
      const improved = await read();
      assert.deepEqual(improved.bestMoves, after.bestMoves);
      assert.equal(improved.highlights[1].setupBest, 5);
      await press(s.review.sameMatch);
      await see(s.campaign.beatBest(5, 4));
      await foxOpening(buildStageBoard(getStage(5), true, () => 0.01).flat());
      await press(s.daily.hint);
      await page.waitForFunction(text => !document.body.innerText.includes(text), {}, s.battle.movesUsed(0) + ' / 4');
      assert.deepEqual(await read(), improved);
      await page.reload();
      await see(s.campaign.beatBest(5, 4));
    }
    if (language === 'ko') {
      for (const [last, line] of [
        ['win', s.rivalry.crownRun(2)],
        ['draw', s.rivalry.tiebreak],
        ['lose', s.rivalry.revenge + ' · ' + s.rivalry.score(3, 0, 1)],
      ]) {
        await page.evaluate(last => {
          const progress = JSON.parse(localStorage.getItem('progress:v1'));
          progress.highlights[0].pinned = true;
          progress.rivals[5] = last === 'lose'
            ? { wins: 3, draws: 0, losses: 1, streak: 0, last, shuffle: true, lostOrder: 'NBQKR', crowned: true }
            : { wins: 1, draws: Number(last === 'draw'), losses: 0, streak: Number(last === 'win'), last, shuffle: false };
          localStorage.setItem('progress:v1', JSON.stringify(progress));
        }, last);
        await page.goto(base + '/highlights');
        await see(line);
        await shot('rival-' + last);
      }
      const lost = await read();
      await press(pinLabel(s.stickers.next, 1, false) + ' · ' + goal, true);
      await foxOpening(buildStageBoard(getStage(5), false).flat());
      assert.deepEqual(await read(), lost);
      const filled = practice.puzzles.slice(0, HIGHLIGHT_LIMIT).map(({ b }, i) => {
        const before = decodeBoard(b);
        const move = findMatingMoves(before, 'w', 1)[0];
        const [item] = saveHighlight([], 5, true, { before, move });
        if (i >= HIGHLIGHT_LIMIT - PIN_LIMIT) item.pinned = true;
        return item;
      });
      await page.evaluate(highlights => {
        const progress = JSON.parse(localStorage.getItem('progress:v1'));
        localStorage.setItem('progress:v1', JSON.stringify({ ...progress, highlights }));
      }, filled);
      await page.goto(base + '/highlights');
      await see(s.review.pinsFull);
      await shot('full');
      const disabled = await page.evaluate(label => [...document.querySelectorAll('[role="button"]')].filter(el =>
        el.getAttribute('aria-label')?.startsWith(label + ' · ') && el.getAttribute('aria-disabled') === 'true').length, s.review.pin);
      assert.equal(disabled, HIGHLIGHT_LIMIT - PIN_LIMIT);
      await press(pinLabel(s.review.unpin, 1), true);
      await see(s.review.pinTip(PIN_LIMIT));
      const replacement = pinLabel(s.review.pin, HIGHLIGHT_LIMIT - 1);
      await page.evaluate(label => [...document.querySelectorAll('[role="button"]')].find(el =>
        el.getAttribute('aria-label') === label).scrollIntoView({ block: 'center' }), replacement);
      await press(replacement, true);
      await see(s.review.pinsFull);
      await shot('repinned');
      const result = (await read()).highlights;
      assert.equal(result.length, HIGHLIGHT_LIMIT);
      assert.equal(result[HIGHLIGHT_LIMIT - PIN_LIMIT].pinned, undefined);
      assert.equal(result[HIGHLIGHT_LIMIT - PIN_LIMIT - 1].pinned, true);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, 'promotion → pinned rematches → reload 1/2 → hint → unpin → replay → league → normal /',
      full ? 'same shuffle' : 'legacy shuffle', '→ stale link');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, await page.evaluate(() => document.body.innerText.slice(-350)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const selected = process.argv.slice(3);
  for (const language of selected.length ? selected : Object.keys(dictionaries)) await check(language);
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
