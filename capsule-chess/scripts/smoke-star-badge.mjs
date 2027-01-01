// node --import ./scripts/register-ts.mjs scripts/smoke-star-badge.mjs http://localhost:8081 [--full] [ko en ...]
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
const target = full ? 91 : 1;
const line = full ? [[18, 15], [15, 11], [11, 3]] : [[23, 13]];
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function run(language) {
  const s = dictionaries[language];
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568, hasTouch: true });
  await page.evaluateOnNewDocument(({ language, limit, target }) => {
    if (sessionStorage.getItem('started')) return;
    sessionStorage.setItem('started', '1');
    const practice = Object.fromEntries(Array.from({ length: limit }, (_, i) => [i + 1, { attempts: 1, hints: 0 }]));
    practice[target] = { attempts: 2, hints: 1 };
    localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
    localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, practice, pieceSkin: 'fox' }));
  }, { language, limit, target });
  const { see, tap, press, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async (name, delay = 400) => {
    await new Promise(resolve => setTimeout(resolve, delay));
    await page.screenshot({ path: `${out}/star-badge-${limit}-${name}-${language}.png` });
  };
  const solve = () => withFixedMoves(async () => {
    for (const [i, [from, to]] of line.entries()) {
      await see(s.daily.movesLeft(line.length - i));
      await tap(from);
      await tap(to);
    }
  });
  const badge = minSize => page.waitForFunction(min => [...document.images].some(img => {
    if (!img.naturalWidth || !decodeURIComponent(img.src).includes('/pieces/fox/wN.')) return false;
    const rect = img.parentElement.getBoundingClientRect();
    return rect.width >= min && rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
  }), { timeout: 5000 }, minSize);

  try {
    await page.goto(base + '/practice');
    await see(s.practice.oneStarLeft);
    await press(`★ ${s.practice.collectStars} · #${target} ▶`);
    await see(s.practice.puzzleTitle(target));
    await solve();
    await see(s.practice.allStars);
    await see(`★ ${limit}/${limit}`);
    await badge(70);
    await shot('earned', 1550);
    await press(s.practice.list);
    await see(full ? s.practice.allSolved : s.demo.sampleSolved);
    await page.reload();
    await see(s.practice.allStars);
    await badge(35);
    await shot('list');
    const saved = await read();
    assert.deepEqual(saved.practice[target], { attempts: 2, hints: 1, replayStar: true });
    assert.equal(saved.pieceSkin, 'fox');
    assert.equal(Object.keys(saved.practice).length, limit);
    assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(s.practice.collectStars));
    // 이미 별이 있는 문제를 풀어도 배지가 또 지급되는 것처럼 보이지 않아야 한다.
    await press(s.practice.puzzleTitle(1) + ' · ' + s.practice.starEarned, true);
    await see(s.practice.alreadySolved);
    await tap(23); await tap(13);
    await see(s.practice.solved);
    assert.deepEqual((await read()).practice, saved.practice);
    assert.deepEqual(errors, []);
    console.log('PASS', language, limit, '320×568 touch: last star, badge, skin, reload and replay');
  } catch (error) {
    await shot('failed');
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-350));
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
