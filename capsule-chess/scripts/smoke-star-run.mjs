// node --import ./scripts/register-ts.mjs scripts/smoke-star-run.mjs http://localhost:8081 [--full] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const full = process.argv.includes('--full');
const languages = process.argv.slice(3).filter(arg => arg !== '--full');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const [first, last, solved, limit] = full ? [31, 91, 91, 120] : [1, 3, 4, 10];
const moves = full ? [[[18, 0], [7, 2]], [[18, 15], [15, 11], [11, 3]]] : [[[23, 13]], [[17, 2]]];

async function run(language) {
  const s = dictionaries[language];
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568, hasTouch: true });
  await page.evaluateOnNewDocument(({ language, first, last, solved, full }) => {
    if (sessionStorage.getItem('started')) return;
    sessionStorage.setItem('started', '1');
    const practice = Object.fromEntries(Array.from({ length: solved }, (_, i) => [i + 1, { attempts: 1, hints: 0 }]));
    practice[first] = { attempts: 1, hints: 1 };
    practice[first + 1] = { attempts: 2, hints: 0, replayStar: true };
    practice[last] = { attempts: 3, hints: 0 };
    if (!full) practice[11] = { attempts: 2, hints: 1 };
    localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
    localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, practice, campaign: { 1: 2 } }));
  }, { language, first, last, solved, full });

  const { see, tap, press, withFixedMoves } = puzzlePage(page, { touch: true });
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await new Promise(resolve => setTimeout(resolve, 650));
    await page.screenshot({ path: `${out}/star-run-${limit}-${name}-${language}.png` });
  };
  const solve = async line => {
    await withFixedMoves(async () => {
      for (const [i, [from, to]] of line.entries()) {
        await see(s.daily.movesLeft(line.length - i));
        await tap(from);
        await tap(to);
      }
    });
    await see(s.practice.solved);
  };

  await page.goto(base + '/practice');
  await see(`★ ${solved - 2}/${limit}`);
  const before = await progress();
  await shot('start');
  await press(`★ ${s.practice.collectStars} · #${first} ▶`);
  await see(s.practice.puzzleTitle(first));
  await press(s.daily.hint);
  await see(s.daily.hintShown);
  await solve(moves[0]);
  assert.deepEqual((await progress()).practice, before.practice);
  await press('★ ' + s.practice.starRetry);
  await see('★ ' + s.practice.starGoal);
  await solve(moves[0]);
  await see(`★ ${solved - 1}/${limit}`);
  await shot('next');
  const nextLabel = `★ ${s.practice.nextStar} · #${last}`;
  if (language === 'es' || language === 'pt' || full) {
    await press(s.daily.close);
    await see(`★ #${last} ▶`);
    await shot('compact');
    await press(nextLabel, true);
  } else {
    await press(nextLabel);
  }
  await see(s.practice.puzzleTitle(last));
  await see('★ ' + s.practice.starGoal);
  await solve(moves[1]);
  await see(`★ ${solved}/${limit}`);
  await press(s.practice.list);
  await see(s.practice.tileInfo(solved, limit));
  await page.reload();
  await see(`★ ${solved}/${limit}`);
  assert.ok(!(await page.evaluate(() => document.body.innerText)).includes(s.practice.collectStars));
  const after = await progress();
  const expected = before.practice;
  expected[first].replayStar = expected[last].replayStar = true;
  assert.deepEqual(after.practice, expected);
  assert.deepEqual(after.campaign, before.campaign);
  await press(`#${solved + 1} ▶`);
  await see(s.practice.puzzleTitle(solved + 1));
  assert.equal(new URL(page.url()).searchParams.has('starRun'), false);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', language, limit, '320×568 touch: retry, skip starred puzzle, return, reload and continue');
}
try {
  for (const language of languages.length ? languages : Object.keys(dictionaries)) await run(language);
} finally {
  await browser.close();
}
