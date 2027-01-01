// 웹 체험판. node --import ./scripts/register-ts.mjs scripts/smoke-practice-stars.mjs http://localhost:8081 [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function run(language) {
  const s = dictionaries[language];
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568, hasTouch: true });
  await page.evaluateOnNewDocument(lang => {
    localStorage.setItem('settings:v1', JSON.stringify({ language: lang, soundEnabled: false }));
    if (!sessionStorage.getItem('started')) {
      sessionStorage.setItem('started', '1');
      localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, campaign: { 1: 2 } }));
    }
  }, language);
  const { see, tap, press } = puzzlePage(page, { touch: true });
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await new Promise(resolve => setTimeout(resolve, 450));
    await page.screenshot({ path: `${out}/practice-star-${name}-${language}.png` });
  };
  const mate = async () => {
    await tap(23);
    await tap(13);
    await see(s.practice.solved);
  };

  await page.goto(base + '/practice/1?fromDaily=1');
  await see(s.practice.instructionOne);
  await press(s.daily.hint);
  await see(s.daily.hintShown);
  await mate();
  const first = await progress();
  assert.deepEqual(first.practice[1], { attempts: 1, hints: 1 });
  await shot('retry');
  await press('★ ' + s.practice.starRetry);
  await see('★ ' + s.practice.starGoal);
  assert.equal(new URL(page.url()).searchParams.get('fromDaily'), '1');
  await mate();
  await see('★ ' + s.practice.starEarned);
  await shot('earned');
  const after = await progress();
  assert.deepEqual(after.practice, { 1: { attempts: 1, hints: 1, replayStar: true } });
  assert.deepEqual(after.daily, first.daily);
  assert.deepEqual(after.campaign, first.campaign);
  await press(s.practice.next + ' ▶');
  await see(s.practice.puzzleTitle(2));
  assert.equal(new URL(page.url()).searchParams.get('fromDaily'), '1');

  await page.goto(base + '/practice');
  await see('★ 1/10');
  await shot('list');
  await press(s.practice.puzzleTitle(1) + ' · ' + s.practice.starEarned, true);
  await see(s.practice.alreadySolved);
  await press(s.daily.hint);
  await see(s.daily.hintShown);
  await mate();
  await see(s.daily.close);
  const result = await page.evaluate(() => document.body.innerText);
  assert.ok(!result.includes(s.practice.starRetry) && !result.includes(s.practice.starEarned));
  assert.deepEqual((await progress()).practice, after.practice);
  assert.deepEqual(errors, []);
  await page.close();
  console.log('PASS', language, '320×568 touch: hint → retry → star → next, reload, permanent star');
}

try {
  for (const language of languages) await run(language);
} finally {
  await browser.close();
}
