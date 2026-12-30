// 첫 문제를 실제로 풀고, 새로고침과 현지 자정 전환까지 확인한다.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { puzzlePage } from './lib/puzzle-page.mjs';
import { findBrowser } from './lib/browser.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 360, height: 740 });
  await page.evaluateOnNewDocument(() => {
    localStorage.setItem('settings:v1', JSON.stringify({ language: 'ko' }));
    if (!localStorage.getItem('progress:v1')) localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true }));
    // 테스트 탭에서만 시계를 바꾼다. 자정 검사는 실제 타이머가 울리도록 둔다.
    const Original = Date;
    const start = Original.now();
    const midnight = Number(sessionStorage.getItem('midnight'));
    const epoch = midnight ? new Original(2026, 9, midnight + 1).getTime() - 4000 : new Original(2026, 9, 1, 12).getTime();
    window.Date = class extends Original {
      constructor(...args) { super(...(args.length ? args : [epoch + Original.now() - start])); }
    };
  });
  const { see, click, tap } = puzzlePage(page);
  const daily = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')).daily);
  const waitForSave = condition => page.waitForFunction(condition, { timeout: 5000 });
  await page.goto(base + '/daily');
  await see('데일리 #1');
  await click('💡 힌트');
  await see('빛나는 기물');
  await tap(0);
  await tap(5);
  await waitForSave(() => JSON.parse(localStorage.getItem('progress:v1')).daily?.pending?.attempts === 2);
  await page.reload();
  await see('남은 수: 2');
  await tap(0);
  await tap(2);
  await waitForSave(() => JSON.parse(localStorage.getItem('progress:v1')).daily?.pending?.moves.length === 2);
  await page.goto(base + '/');
  await see('이어 풀기 ▶');
  await click('이어 풀기 ▶');
  await see('남은 수: 1');
  await click('💡 힌트');
  await see('빛나는 기물');
  await page.reload();
  await see('빛나는 기물');
  assert.equal((await daily()).pending.hints, 2);
  await tap(21);
  await tap(6);
  await see('퍼즐 성공!');
  const saved = await daily();
  assert.deepEqual(saved.records['2026-10-01'], { solved: true, attempts: 2, hints: 2 });
  assert.equal(saved.pending, undefined);
  assert.equal(saved.streak, 1);
  console.log('PASS: retry, home resume, hint, reload and first solve');

  await page.evaluate(() => sessionStorage.setItem('midnight', '1'));
  await page.reload();
  await see('다음 퍼즐까지');
  await see('데일리 #2');
  await see('남은 수: 2');
  await click('💡 힌트');
  await see('빛나는 기물');
  await waitForSave(() => JSON.parse(localStorage.getItem('progress:v1')).daily?.pending?.dateKey === '2026-10-02');
  assert.deepEqual((await daily()).records, saved.records);
  assert.equal((await daily()).pending.hints, 1);
  console.log('PASS: local midnight opens a fresh puzzle and preserves the previous result');

  await page.evaluate(() => sessionStorage.setItem('midnight', '2'));
  await page.goto(base + '/');
  await see('이어 풀기 ▶');
  await see('오늘의 퍼즐 #3');
  await see('풀기 ▶');
  assert.ok(!(await page.evaluate(() => document.body.innerText)).includes('이어 풀기'));
  await page.evaluate(() => sessionStorage.setItem('midnight', '31'));
  await page.goto(base + '/ranked');
  await see('시즌 1');
  await see('시즌 2');
  assert.deepEqual(errors, []);
  console.log('PASS: home drops yesterday’s resume button and the lobby rolls over to November');
} finally {
  await browser.close();
}
