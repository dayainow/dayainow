// 웹 체험판에서 실행. node --import ./scripts/register-ts.mjs scripts/smoke-one-more.mjs http://localhost:8081 ko en
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { BOARD_SIZE } from '../src/engine/chessEngine.ts';
import { findMatingMoves } from '../src/engine/mateSolver.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { decodeBoard } from '../src/puzzles/codec.ts';
import practice from '../src/puzzles/practice.json' with { type: 'json' };
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const route = path => new URL(base + path).pathname;
const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(language, mode = 'daily') {
  const s = dictionaries[language];
  assert.ok(s?.practice.oneMore, 'Missing practice.oneMore for ' + language);
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, tap, press } = puzzlePage(page);
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = name => page.screenshot({ path: `${out}/one-more-${name}-${language}.png` });

  const openPractice = async (number, chain = false) => {
    if (chain) await press(s.practice.next + ' ▶');
    else await press(s.practice.oneMore, true);
    await page.waitForFunction(path => location.pathname === path, {}, route('/practice/' + number));
    await see(s.practice.puzzleTitle(number));
    const url = new URL(page.url());
    assert.equal(url.pathname, route('/practice/' + number));
    assert.equal(url.searchParams.get('fromDaily'), '1');
    await see(s.daily.movesLeft(1));
    await wait(450);
  };
  const solve = async number => {
    const [mate] = findMatingMoves(decodeBoard(practice.puzzles[number - 1].b), 'w', 1);
    await tap(mate.fromR * BOARD_SIZE + mate.fromC);
    await tap(mate.toR * BOARD_SIZE + mate.toC);
    await see(mode === 'limit' && number === 10 ? s.practice.allStars : s.practice.solved);
    assert.deepEqual((await progress()).practice[number], { attempts: 1, hints: 0 });
  };

  try {
    await page.setViewport({ width: 320, height: 568 });
    await page.evaluateOnNewDocument((language, mode) => {
      // 테스트 탭에만 데일리 #1과 같은 응수를 고정한다.
      const Original = Date;
      window.Date = class extends Original {
        constructor(...args) { super(...(args.length ? args : [2026, 9, 1, 12])); }
      };
      Math.random = () => 0.01;
      if (localStorage.getItem('progress:v1')) return;
      const streak = mode === 'reward' ? 6 : 0;
      const practice = {};
      if (mode === 'limit') for (let n = 1; n <= 8; n++) practice[n] = { attempts: 1, hints: 0 };
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', practice,
        daily: { streak, bestStreak: streak, lastSolved: streak ? '2026-09-30' : null, records: {} },
        achievements: streak ? { streak_3: '2026-09-27' } : {},
      }));
    }, language, mode);
    await page.goto(base + '/daily');
    await see(s.daily.movesLeft(2));
    await tap(0); await tap(2);
    await see(s.daily.movesLeft(1));
    await tap(21); await tap(6);
    await see(s.daily.solved);
    if (mode === 'reward') await see(s.themes.unlockedToast(s.themes.names.aurora));
    await wait(language === 'ko' ? 1600 : 500);
    await shot(mode);
    const { daily } = await progress();
    assert.equal(daily.streak, mode === 'reward' ? 7 : 1);
    assert.deepEqual(daily.records['2026-10-01'], { solved: true, attempts: 1, hints: 0 });
    assert.equal(daily.pending, undefined);
    if (mode === 'limit') {
      await openPractice(9);
      await solve(9);
      await openPractice(10, true);
      await solve(10);
      await press(s.screens.daily);
      await page.waitForFunction(path => location.pathname === path, {}, route('/daily'));
      await see(s.daily.alreadySolved);
      await wait(650);
      assert.equal(await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
        .some(button => button.getAttribute('aria-label') === label), s.practice.oneMore), false);
      assert.deepEqual((await progress()).daily, daily);
      const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
      if (base.endsWith(':8081')) assert.equal(sample, null);
      if (base.endsWith(':8082')) {
        assert.equal(sample.dailyPracticeMoves, 2);
        assert.equal(sample.dailyPracticeSolves, 2);
      }
      await shot('complete');
    } else {
      await openPractice(1);
      await solve(1);
      await press(s.daily.close);
      await press(s.screens.daily);
      await see(s.daily.alreadySolved);
      await wait(450);
      if (mode === 'daily') await shot('return');
      await openPractice(2);
      assert.deepEqual((await progress()).daily, daily);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, mode, mode === 'limit' ? 'demo #10 ceiling' : 'daily → #1 → daily → #2, streak intact');
  } catch (error) {
    await shot('failed-' + mode);
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of languages) await check(language);
  await check(languages[0], 'reward');
  await check(languages[0], 'limit');
} finally {
  await browser.close();
}
