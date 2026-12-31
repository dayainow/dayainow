// node --import ./scripts/register-ts.mjs scripts/smoke-warmup.mjs http://localhost:8081
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BOARD_SIZE } from '../src/engine/chessEngine.ts';
import { findMatingMoves } from '../src/engine/mateSolver.ts';
import { ko as s } from '../src/i18n/ko.ts';
import { decodeBoard } from '../src/puzzles/codec.ts';
import practice from '../src/puzzles/practice.json' with { type: 'json' };
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function run(source) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press } = puzzlePage(page);
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: `${out}/warmup-${source}-${name}-ko.png` });
  const route = path => page.waitForFunction(expected => location.pathname === expected, {}, path);

  try {
    await page.setViewport({ width: 320, height: 568 });
    await page.evaluateOnNewDocument(() => {
      const Original = Date;
      window.Date = class extends Original {
        constructor(...args) { super(...(args.length ? args : [2026, 9, 1, 12])); }
      };
      Math.random = () => 0.01;
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language: 'ko', soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 2: 2, 3: 1, 4: 1 },
        practice: { 1: { attempts: 2, hints: 1 } },
      }));
    });
    const daily = source === 'daily';
    const path = daily ? '/daily' : '/campaign/5';
    await page.goto(base + path);
    if (daily) {
      await see(s.daily.movesLeft(2));
      await tap(0); await tap(2);
      await see(s.daily.movesLeft(1));
      await page.waitForFunction(() => JSON.parse(localStorage.getItem('progress:v1')).daily?.pending?.moves.length === 2);
    } else {
      await press(s.league.start);
      await see(s.campaign.hint);
      await page.evaluate(() => { Math.random = () => 0.9; });
      for (const [i, [from, to]] of [[15, 10], [16, 11], [22, 16], [23, 22]].entries()) {
        await see(s.battle.movesUsed(i));
        await page.waitForFunction(hint => [...document.querySelectorAll('[role="button"]')].some(
          e => e.innerText.trim() === hint && e.getAttribute('aria-disabled') !== 'true'), {}, s.campaign.hint);
        await tap(from); await tap(to);
      }
      await see(s.rivalry.revenge);
    }
    const before = await progress();
    if (daily) assert.equal(before.daily.pending.dateKey, '2026-10-01');
    else assert.equal(before.rivals[5].losses, 1);
    await press(daily ? s.daily.tryOneMove + ' ›' : s.campaign.practiceFirst);
    await route('/practice/2');
    assert.equal(new URL(page.url()).searchParams.get(daily ? 'fromDaily' : 'fromStage'), daily ? 'warmup' : '5');
    await see(s.practice.puzzleTitle(2));
    await see(s.practice.instructionOne);
    const [mate] = findMatingMoves(decodeBoard(practice.puzzles[1].b), 'w', 1);
    await tap(mate.fromR * BOARD_SIZE + mate.fromC);
    await tap(mate.toR * BOARD_SIZE + mate.toC);
    await see(s.practice.solved);
    await wait(450);
    await shot('solved');
    await press(daily ? s.screens.daily : s.campaign.backToBattle);
    await route(path);
    if (daily) {
      await see(s.daily.movesLeft(1));
    } else {
      await see(s.league.opponents[4]);
      await see(s.rivalry.afterLoss[4]);
      await see(s.rivalry.revenge);
    }
    await wait(600);
    await shot('return');
    const after = await progress();
    assert.deepEqual(after.practice, { ...before.practice, 2: { attempts: 1, hints: 0 } });
    assert.deepEqual(after.daily, before.daily);
    assert.deepEqual(after.campaign, before.campaign);
    assert.deepEqual(after.rivals, before.rivals);
    if (daily) {
      // 남은 수 표시뿐 아니라 원래 판의 마지막 수가 실제로 통하는지 확인한다.
      await tap(21); await tap(6);
      await see(s.daily.solved);
      assert.deepEqual((await progress()).daily.records['2026-10-01'], { solved: true, attempts: 1, hints: 0 });
    }
    assert.deepEqual(errors, []);
    console.log('PASS', source, '→ warm-up #2 →', daily ? 'resume and solve daily' : 'same rival with one loss');
  } catch (error) {
    await shot('failed');
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  await run('daily');
  await run('loss');
} finally {
  await browser.close();
}
