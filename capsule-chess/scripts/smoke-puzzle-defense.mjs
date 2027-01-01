// node --import ./scripts/register-ts.mjs scripts/smoke-puzzle-defense.mjs http://localhost:8081
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { ko as s } from '../src/i18n/ko.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568, hasTouch: true });
  await page.evaluateOnNewDocument(() => {
    const Original = Date;
    window.Date = class extends Original {
      constructor(...args) { super(...(args.length ? args : [2026, 9, 1, 12])); }
    };
    localStorage.setItem('settings:v1', JSON.stringify({ language: 'ko', soundEnabled: false }));
    if (!localStorage.getItem('progress:v1')) localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true }));
  });
  const { see, tap, press } = puzzlePage(page, { touch: true });
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  // 화살표 끝의 테두리가 실제 도착 칸에 겹치며 판 전체가 터치 가능한지 확인한다.
  const target = () => page.evaluate(() => {
    const board = [...document.querySelectorAll('div')].find(el =>
      getComputedStyle(el).borderTopWidth === '4px' && el.querySelectorAll('div[tabindex="0"]').length === 25);
    const cells = [...board.querySelectorAll('div[tabindex="0"]')];
    const box = [...board.querySelectorAll('[aria-hidden="true"] div')].find(el =>
      getComputedStyle(el).borderTopWidth === '3px')?.getBoundingClientRect();
    return cells.map(cell => {
      const rect = cell.getBoundingClientRect();
      const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
      if (!cell.contains(document.elementFromPoint(x, y))) throw Error('Covered cell');
      return box && Math.abs(x - box.x - box.width / 2) < 2 && Math.abs(y - box.y - box.height / 2) < 2;
    }).indexOf(true);
  });
  async function miss(from, to, text, square, name) {
    await tap(from);
    await tap(to);
    await see(text);
    await new Promise(resolve => setTimeout(resolve, 600));
    assert.equal(await target(), square);
    await page.screenshot({ path: `${out}/defense-${name}-ko.png` });
    await page.waitForFunction(text => !document.body.innerText.includes(text), {}, text);
    assert.equal(await target(), -1);
  }

  await page.goto(base + '/daily');
  await see(s.daily.title(1));
  await miss(0, 1, s.daily.kingEscape, 9, 'escape');
  assert.deepEqual((await progress()).daily.pending, {
    dateKey: '2026-10-01', moves: [], attempts: 2, hints: 0, hintActive: false,
  });
  await press(s.daily.hint);
  await tap(0); await tap(2);
  await see(s.daily.movesLeft(1));
  await tap(21); await tap(6);
  await see(s.daily.solved);
  assert.deepEqual((await progress()).daily.records['2026-10-01'], { solved: true, attempts: 2, hints: 1 });

  await page.goto(base + '/practice/1');
  await see(s.practice.puzzleTitle(1));
  await miss(21, 12, s.daily.canCapture, 12, 'capture');
  await miss(15, 10, s.daily.needCheck, -1, 'no-check');
  await tap(23); await tap(13);
  await see(s.practice.solved);
  assert.deepEqual((await progress()).practice[1], { attempts: 3, hints: 0 });
  assert.deepEqual(errors, []);
  console.log('PASS: 320×568 touch, escaping king, capture, missing check, resets and solved records');
} finally {
  await browser.close();
}
