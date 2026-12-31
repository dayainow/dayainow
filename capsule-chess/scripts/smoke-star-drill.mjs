// node --import ./scripts/register-ts.mjs scripts/smoke-star-drill.mjs http://localhost:8081 [ko en ...]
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
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// 1단계 7수째에 d3→d4로 두면 8수째 이기고, d3→d5로 두면 바로 이긴다.
const line = [[18, 13], [17, 12], [13, 9], [23, 8], [22, 18], [8, 13], [13, 8], [8, 3]];
const mate = [13, 3];
const suggested = [9, 4];
const fiveMoves = [...line.slice(0, 4), [8, 3]];
// 더 일찍 메이트할 기회가 있었지만 7수째에는 없었다.
const noMateAtPar = [...line.slice(0, 5), [12, 6], [8, 3], [3, 0]];

async function check(language, scenario = 'practice') {
  const s = dictionaries[language];
  const { review } = s;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { press, see, tap } = puzzlePage(page);
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async (name, delay = 400) => {
    await wait(delay);
    const prefix = scenario === 'practice' ? '' : scenario + '-';
    await page.screenshot({ path: `${out}/star-drill-${prefix}${name}-${language}.png` });
  };
  const move = async ([from, to]) => { await tap(from); await tap(to); };
  const play = async moves => {
    for (const [used, action] of moves.entries()) {
      await see(s.battle.movesUsed(used));
      // 상대의 응수가 끝나야 힌트가 다시 켜진다. 첫 수에 힌트를 쓰면 그 수를 둘 때까지 꺼져 있다.
      if (used > 0) {
        await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
          el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'),
        { timeout: 12000 }, s.campaign.hint);
      }
      await move(action);
    }
    await see(s.battle.movesUsed(moves.length));
  };
  const open = async () => {
    await press(review.starDrill);
    await see(review.starGoal(7));
  };
  const checkWin = async (stars, wins, best = stars) => {
    await see('★'.repeat(stars) + '☆'.repeat(3 - stars));
    const saved = await read();
    assert.deepEqual(saved.campaign, { 1: best });
    assert.deepEqual(saved.rivals[1], { wins, losses: 0, draws: 0, streak: wins, last: 'win', shuffle: false,
      ...(wins >= 3 && { crowned: true }) });
    assert.deepEqual(saved.skinFirstWins, { dragon: 1 });
    assert.equal(saved.pieceSkin, 'dragon');
    return saved;
  };

  try {
    await page.setViewport({ width: 320, height: 568 });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    const previous = scenario === 'mastered' ? 3 : scenario === 'crown' ? 2 : 0;
    await page.evaluateOnNewDocument((language, previous) => {
      Math.random = () => 0.01;
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      const progress = { onboarded: true, guideDone: true, pieceSkin: 'dragon' };
      if (previous) {
        progress.campaign = { 1: previous };
        progress.rivals = { 1: { wins: 1, losses: 0, draws: 0, streak: 1, last: 'win', shuffle: false } };
        progress.skinFirstWins = { dragon: 1 };
      }
      localStorage.setItem('progress:v1', JSON.stringify(progress));
    }, language, previous);
    await page.goto(base + '/campaign/1?firstBattle=1', { timeout: 60000 });
    await page.waitForFunction(text => document.body.innerText.includes(text), { timeout: 60000 }, s.campaign.hint);
    if (scenario === 'hint') {
      await press(s.campaign.hint);
      await see(s.battle.goal(2, 13));
    }
    await play(scenario === 'noMate' ? noMateAtPar : line);
    await see(previous ? s.campaign.cleared : s.stickers.collected);
    const before = await checkWin(2, previous ? 2 : 1, Math.max(2, previous));
    assert.deepEqual(before.bestMoves, scenario === 'hint' ? {} : { 1: 8 });
    if (scenario !== 'hint') await see(s.campaign.bestMoves(8));
    if (scenario !== 'practice' && scenario !== 'crown') {
      await see(s.campaign.starTarget(7));
      if (scenario === 'hint') await see(s.campaign.helpCapped);
      assert.equal(await page.evaluate(label => document.body.innerText.includes(label), review.starDrill), false);
      assert.deepEqual(errors, []);
      console.log('PASS', language, scenario, '8 moves → no drill');
      return;
    }
    await see(review.starPreview(8, 7));
    await shot('result', 1550);
    await open();
    await see(review.starSafe);
    if (scenario === 'crown') {
      await move(mate);
      await see(review.starSolved);
      await press(review.drillShow);
      await see(review.best(s.pieces.Q, 'd3', 'd5'));
      await see(review.starPlayed);
      await shot('review');
      await press(review.close, true);
      await see(s.rivalry.crownPoint);
      await press(s.rivalry.crownTry + ' · ' + s.stickers.rematch, true);
      await see(s.battle.movesUsed(0));
      assert.deepEqual(await read(), before);
      assert.deepEqual(errors, []);
      console.log('PASS', language, '2 wins → alternate mate → review → crown rematch');
      return;
    }
    await shot('practice');
    if (language === 'ko') {
      await move(line[6]);
      await see(review.drillAgain);
      await shot('miss');
      await press(review.drillAgain);
      await press(s.daily.hint);
      await see(s.campaign.hintPiece);
      await tap(suggested[0]);
      await see(s.campaign.hintTarget);
      await tap(suggested[1]);
      await see(review.starSolved);
      await press(review.legendPlayed, true);
      await see(review.starPlayed);
      await shot('played');
      await press(review.legendBest, true);
      await see(review.starSolved);
      assert.deepEqual(await read(), before);
      await press(review.close, true);
      await see(s.stickers.collected);
      assert.deepEqual(await read(), before);
      await open();
    }
    await move(mate);
    await see(review.starSolved);
    await shot('solved');
    assert.deepEqual(await read(), before);
    await press(s.campaign.retryStars);
    await see(s.battle.movesUsed(0));
    await see(s.battle.goal(3, 7));
    await see(s.league.opponents[0]);
    assert.deepEqual(await read(), before);
    if (language === 'ko') await shot('retry');
    await play([...line.slice(0, 6), mate]);
    await see(s.rivalry.crownPoint);
    await see(s.campaign.bestChange(8, 7));
    await see(s.campaign.movesSaved(1));
    await see(review.practicedWin);
    assert.deepEqual((await checkWin(3, 2)).bestMoves, { 1: 7 });
    await shot('won', 1550);
    await press(review.practicedWin, true);
    await see('d3 → d5');
    await press(review.close);
    await see(review.practicedWin);
    await press(s.campaign.retryBest(7));
    await see(s.battle.movesUsed(0));
    await play(fiveMoves);
    await see(s.rivalry.crowned);
    await see(s.campaign.bestChange(7, 5));
    await see(s.campaign.movesSaved(2));
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), review.practicedWin));
    const crowned = await checkWin(3, 3);
    assert.deepEqual(crowned.bestMoves, { 1: 5 });
    await shot('record', 1550);
    // 왕관과 신기록이 함께 떠도 화면 아래 버튼까지 가려지지 않아야 한다.
    const visible = await page.evaluate(labels => labels.every(label =>
      [...document.querySelectorAll('[role="button"]')].some(button => {
        if (button.innerText.trim() !== label && button.getAttribute('aria-label') !== label) return false;
        const r = button.getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
          && button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      })), [s.campaign.retryBest(5), s.stickers.back, s.review.open, s.stickers.next]);
    assert.ok(visible, language + ' record actions');
    await page.goto(base + '/campaign/1');
    await see(s.campaign.bestMoves(5));
    await shot('intro', 1000);
    await press(s.league.start);
    await see(s.battle.movesUsed(0));
    assert.deepEqual(await read(), crowned);
    if (language === 'ko') {
      // 동률은 신기록이 아니다. 최단 기록과 연승을 따로 검사한다.
      await play(fiveMoves);
      await see(s.campaign.retryBest(5));
      assert.deepEqual((await checkWin(3, 4)).bestMoves, { 1: 5 });
      assert.ok(!await page.evaluate(t => document.body.innerText.includes(t), s.campaign.movesSaved(0)));
      await shot('tie', 1550);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, '8 moves → mate practice → 7 moves → 5 moves + crown → saved best on return');
  } catch (error) {
    await shot('fail');
    console.error(language, scenario, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-600));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of languages) await check(language);
  if (languages.includes('ko')) {
    for (const scenario of ['noMate', 'hint', 'mastered', 'crown']) await check('ko', scenario);
  }
} finally {
  await browser.close();
}
