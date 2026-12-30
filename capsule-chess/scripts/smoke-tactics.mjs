// node --import ./scripts/register-ts.mjs scripts/smoke-tactics.mjs http://localhost:8081
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { pickAiMove } from '../src/engine/chessAI.ts';
import { simulateMove } from '../src/engine/chessEngine.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function play(language, id) {
  const s = dictionaries[language];
  const t = s.tactics;
  const stage = getStage(id);
  const style = stage.ai.style;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 320, height: 568 });
  await page.evaluateOnNewDocument(language => {
    localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
    localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, campaign: { 1: 3, 2: 3, 3: 3 } }));
    // 실수 확률보다 높은 값으로 고정해 실제 성향 선택 경로로 응수한다.
    Math.random = () => 0.79;
  }, language);
  const { see, click, tap } = puzzlePage(page);
  const shot = name => page.screenshot({ path: out + '/' + name + '-' + language + '.png' });
  const tag = '[aria-label="' + t.names[style] + ' · ' + t.title + '"]';
  const close = '[aria-label="' + s.rules.close + '"]';
  const checkVisible = async label => {
    const box = await page.evaluate(label => {
      const el = [...document.querySelectorAll('div')].reverse().find(el => el.innerText === label);
      return el?.getBoundingClientRect().toJSON();
    }, label);
    assert.ok(box && box.top >= 0 && box.bottom <= 568 && box.left >= 0 && box.right <= 320,
      language + ' ' + label + ' ' + JSON.stringify(box));
  };
  try {
    await page.goto(base + '/campaign/' + id);
    await see(s.league.start);
    await wait(1100);
    await page.click('[aria-label*="' + s.campaign.starTarget(stage.par) + '"]');
    await wait(250);
    await shot('intro');
    await checkVisible(s.league.start);
    await click(s.league.start);
    await see(t.tips[style]);
    await wait(1200);
    await shot('play');
    await checkVisible(t.names[style] + ' ›');
    const boardSize = await page.evaluate(() => [...document.querySelectorAll('div')].find(el =>
      getComputedStyle(el).borderTopWidth === '4px' && el.querySelectorAll('div[tabindex="0"]').length === 25
    )?.getBoundingClientRect().width);
    assert.ok(boardSize >= 190, language + ' board too small ' + boardSize);
    await page.click(tag);
    await see(t.examples[style]);
    for (const kind of ['attack', 'trap', 'guard']) {
      await click(t.names[kind]);
      await see(t.examples[kind]);
      await click(t.before);
      await see(t.guess);
      await wait(120);
      if (language === 'ko' && kind === 'guard') await shot('before');
      await click(t.after);
      await see(t.examples[kind]);
      await wait(150);
      await shot('plan-' + kind);
      await checkVisible(t.tips[kind]);
    }
    await page.click(close);
    await wait(400);
    await tap(17); await tap(12);
    await see(s.battle.movesUsed(1));
    // 짧은 AI 대기 상태를 건너뛸 수 있으므로 실제 응수 후 기물 배치로 확인한다.
    const blue = simulateMove(buildStageBoard(stage), { fromR: 3, fromC: 2, toR: 2, toC: 2 });
    const expected = simulateMove(blue, pickAiMove(blue, stage.ai, () => 0.79)).flat();
    await page.waitForFunction(expected => {
      const board = [...document.querySelectorAll('div')].find(el =>
        getComputedStyle(el).borderTopWidth === '4px' && el.querySelectorAll('div[tabindex="0"]').length === 25);
      const cells = board?.querySelectorAll('div[tabindex="0"]');
      return cells && expected.every((piece, i) =>
        (cells[i].querySelector('[aria-label]')?.getAttribute('aria-label') ?? null) === piece);
    }, { timeout: 10000 }, expected);
    await wait(500);
    await page.click(tag);
    await see(t.examples[style]);
    await page.click(close);
    await wait(400);
    await see(s.battle.movesUsed(1));
    assert.deepEqual(errors, []);
    console.log('PASS', language, style, boardSize, 'intro → compare styles → AI reply → reopen');
  } catch (error) {
    await shot('tactics-fail');
    console.error(language, errors, (await page.evaluate(() => document.body.innerText)).slice(-450),
      await page.evaluate(() => [...document.querySelectorAll('[role=button]')].map(n => n.getAttribute('aria-label')).slice(0, 4)));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const languages = process.argv.slice(3).length ? process.argv.slice(3) : Object.keys(dictionaries);
  for (const [index, language] of languages.entries()) await play(language, 2 + index % 3);
} finally {
  await browser.close();
}
