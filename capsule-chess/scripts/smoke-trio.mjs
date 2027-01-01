// node --import ./scripts/register-ts.mjs scripts/smoke-trio.mjs http://localhost:8081 [--full] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const full = process.argv.includes('--full');
const languages = process.argv.slice(3).filter(arg => arg !== '--full');
const limit = full ? 120 : 10;
const numbers = full ? [1, 31, 91] : [1, 2, 3];
const lines = full ? [[[23, 13]], [[18, 0], [7, 2]], [[18, 15], [15, 11], [11, 3]]] :
  [[[23, 13]], [[6, 1]], [[17, 2]]];
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function run(language) {
  const s = dictionaries[language];
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568, hasTouch: true });
  await page.evaluateOnNewDocument(({ language, limit }) => {
    if (sessionStorage.getItem('started')) return;
    sessionStorage.setItem('started', '1');
    const practice = Object.fromEntries(Array.from({ length: limit }, (_, i) => [i + 1, { attempts: 1, hints: 0 }]));
    practice[1] = { attempts: 2, hints: 1 };
    localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
    localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, practice, pieceSkin: 'dragon' }));
  }, { language, limit });
  const { see, tap, press, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async (name, delay = 400) => {
    await new Promise(resolve => setTimeout(resolve, delay));
    await page.screenshot({ path: `${out}/trio-${limit}-${name}-${language}.png` });
  };
  const solve = async line => {
    for (const [j, [from, to]] of line.entries()) {
      await see(s.daily.movesLeft(line.length - j));
      await tap(from); await tap(to);
    }
  };
  const round = async clean => {
    for (const [i, line] of lines.entries()) {
      await see(`${i + 1}/3 · #${numbers[i]}`);
      await see('★ ' + s.practice.starGoal);
      if (!clean && i === 0) {
        await shot('board');
        await tap(21); await tap(12);
        await see(s.daily.canCapture);
        await see(s.practice.noStar);
      }
      if (!clean && i === 1) {
        await press(s.daily.hint);
        await see(s.daily.hintShown);
      }
      await solve(line);
      if (i < 2) await press(s.practice.next + ' ▶');
    }
    await see(`★ ${clean ? 3 : 1}/3 · ${s.practice.starGoal}`);
    if (clean) await see(s.practice.perfectTrio);
    await shot(clean ? 'perfect' : 'retry', clean ? 1500 : 400);
  };
  const collectMissed = async () => {
    await press(s.practice.retryMissed(2));
    await see(`1/2 · #${numbers[0]}`);
    await see('★ 1/3');
    await solve(lines[0]);
    await press(s.practice.next + ' ▶');
    await see(`2/2 · #${numbers[1]}`);
    await see('★ 2/3');
    // 힌트를 쓴 문제 하나만 남겨 두고 그 자리에서 재시작을 반복한다.
    for (let i = 0; i < 2; i++) {
      await press(s.daily.hint);
      await see(s.daily.hintShown);
      await solve(lines[1]);
      await see(`★ 2/3 · ${s.practice.starGoal}`);
      if (!i) await shot('one-left');
      await press(s.practice.retryMissed(1));
      await see(`1/1 · #${numbers[1]}`);
      await see('★ ' + s.practice.starGoal);
    }
    await solve(lines[1]);
    await see(s.practice.allStars);
    await shot('collected', 1500);
    const text = await page.evaluate(() => document.body.innerText);
    assert.ok(text.includes('★ 3/3') && !text.includes(s.practice.perfectTrio));
    assert.ok(!text.includes(s.practice.retryMissed(1)));
  };
  try {
    await page.goto(base + '/practice/trio');
    await see(s.practice.oneStarLeft);
    const start = s.practice.trio + ' ▶';
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(start));
    // 마지막 별을 직접 따고 배지 화면에서도 도전할 수 있는지 확인한다.
    await press(`★ ${s.practice.collectStars} · #1 ▶`);
    await see(s.practice.puzzleTitle(1));
    await tap(23); await tap(13);
    await see(s.practice.allStars);
    await press(start);
    await see('★ 0/3');
    assert.equal(new URL(page.url()).pathname, new URL(base + '/practice/trio').pathname);
    await page.goto(base + '/practice');
    await see(s.practice.allStars);
    const before = await read();
    assert.equal(before.practice[1].replayStar, true);
    await shot('list');
    await withFixedMoves(async () => {
      await press(start);
      await round(false);
      await collectMissed();
      await press(s.practice.retryTrio);
      await see('★ 0/3');
      await round(true);
      await press(s.practice.newTrio);
      await see(`1/3 · #${full ? 2 : 4}`);
      await see('★ 0/3');
    });
    assert.deepEqual(await read(), before);
    assert.deepEqual(errors, []);
    console.log('PASS', language, limit, '320×568 touch: lock, missed 2 → 1 → 1, collect, reset, perfect, reshuffle, records unchanged');
  } catch (error) {
    await shot('failed');
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-400));
    throw error;
  } finally {
    await page.close();
  }
}

try {
  for (const language of languages.length ? languages : Object.keys(dictionaries)) await run(language);
} finally {
  await browser.close();
}
