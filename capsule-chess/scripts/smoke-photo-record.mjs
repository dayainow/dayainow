// node --import ./scripts/register-ts.mjs scripts/smoke-photo-record.mjs http://localhost:8081 [--drill | --improve | --late | --crown] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { SKINS } from '../src/campaign/skins.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const opening = buildStageBoard(getStage(5), true, () => 0.01).flat();
const improve = process.argv.includes('--improve');
const crown = process.argv.includes('--crown');
const late = crown || process.argv.includes('--late');
const drill = late || improve || process.argv.includes('--drill');
const previous = late ? 6 : improve ? 7 : undefined;
const seed = {
  ...(crown ? { rivals: { 5: { wins: 2, draws: 0, losses: 0, last: 'win', streak: 2, shuffle: true } } } : {}),
  ...(previous ? { photoRecords: { fox: { stage: 5, order: 'NBQKR', best: previous } } } : {}),
  onboarded: true, guideDone: true, pieceSkin: 'mech',
  campaign: { 1: 3, 2: 3, 3: 3, 4: 2, 5: 2 }, shiny: { 1: true, 5: true }, bestMoves: { 5: 12 },
  skinFirstWins: { dragon: 1, fox: 5, mech: 2, classic: 1, stellar: 3, grove: 1 }, photoStars: SKINS,
};
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(language, helped = false) {
  const s = dictionaries[language];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap, foxOpening, withFixedMoves } = puzzlePage(page, { touch: true });
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shot = async name => {
    await wait(name === 'photo' ? 500 : 1400);
    await page.screenshot({ path: out + '/photo-record-' + name + '-' + language + '.png' });
  };
  const play = async (slower, short = false) => {
    const detour = late ? [[9, 13], [13, 9]] : [[20, 11]];
    const line = [[15, 10], [17, 12], [16, 10], [21, 9], ...(slower ? detour : []), [10, 6]];
    const best = short ? 4 : slower ? previous : 6;
    for (const [i, [from, to]] of line.entries()) {
      const cue = !helped && best && (i === best - 1 ? 'match' : best > 4 && i === best - 2 ? 'beat' : null);
      await see(cue ? s.battle.recordGoal[cue] + ' ' + i + ' / ' + (i + 1) : s.battle.movesUsed(i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
      if (short && cue === 'match') {
        await shot('match-short');
        await press(s.game.undo);
        await see(s.battle.movesUsed(2));
        const text = await page.evaluate(() => document.body.innerText);
        assert.ok(!text.includes(s.battle.recordGoal.match) && !text.includes(s.battle.movesUsed(2) + ' / '));
        return;
      }
      if (late && slower && cue) await shot('pace-' + cue);
      if (crown) {
        const text = await page.evaluate(() => document.body.innerText);
        assert.equal(text.includes('2/3'), slower, 'Only an unfinished crown streak should be shown');
        if (slower && !helped && i === best) {
          await see(s.rivalry.crownStillOn);
          await shot('crown');
          const singleLine = await page.evaluate(message => [...document.querySelectorAll('div')].some(el =>
            !el.children.length && el.innerText === message && el.getBoundingClientRect().height > 0 &&
            el.getBoundingClientRect().height <= parseFloat(getComputedStyle(el).lineHeight) + 1 &&
            el.scrollWidth <= el.clientWidth), s.rivalry.crownStillOn);
          assert.ok(singleLine, 'The crown reminder must fit on one line at 320px');
          assert.deepEqual((await read()).rivals, seed.rivals);
        } else {
          assert.ok(!text.includes(s.rivalry.crownStillOn));
        }
      }
      if ((helped && i > 0) || i >= best) {
        const text = await page.evaluate(() => document.body.innerText);
        assert.ok(!text.includes(s.battle.movesUsed(i) + ' / '));
        for (const label of Object.values(s.battle.recordGoal)) assert.ok(!text.includes(label));
      }
      if (helped && i === 0) {
        await press(s.daily.hint);
        await see(s.campaign.hintPiece);
      }
      if (drill && !slower && i === 4) {
        await see(s.review.familiar);
        await shot('familiar');
      }
      await tap(from); await tap(to);
    }
  };
  const chooseFox = async () => {
    await page.goto(base + '/');
    await press(s.skins.photo + ' · ★ 6/6', true);
    await press(s.skins.names.fox, true);
    await see(s.skins.names.fox + ' · 6/6');
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    await page.evaluateOnNewDocument((language, seed) => {
      if (localStorage.getItem('progress:v1')) return;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify(seed));
    }, language, seed);
    await chooseFox();
    await withFixedMoves(async () => {
      await press(s.skins.rematchWith(s.skins.names.fox) + ' ›', true);
      await foxOpening(opening);
      await see(previous ? s.campaign.beatBest(previous, previous - 1) : s.skins.photoRecord);
      await see(s.stickers.noHelp);
      await play(true);
      await see(late ? s.campaign.retryBest(5) : improve ? s.campaign.bestChange(7, 6) : s.campaign.bestMoves(6));
    });
    await shot(helped ? 'helped' : 'first');
    const first = await read();
    assert.deepEqual(first.photoRecords, { fox: { stage: 5, order: 'NBQKR', best: 6 } });
    if (crown) {
      await see(s.rivalry.crowned);
      assert.equal(first.rivals[5].streak, 3);
      assert.equal(first.rivals[5].crowned, true);
    }
    if (helped) {
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.review.drillTitle(5)));
      assert.deepEqual(errors, []);
      console.log('PASS', language, 'hint → no record practice');
      return;
    }
    if (drill) {
      const practice = late ? s.review.drillTitle(5) : s.review.starDrill;
      if (late) {
        await see('7 → 5');
        assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.review.starDrill));
      }
      await press(practice, true);
      await see(s.review.starGoal(5));
      await shot('practice');
      if (language === 'ko') {
        await tap(20); await tap(11);
        await see(s.review.drillMiss);
        await press(s.review.drillAgain);
      }
      await tap(10); await tap(6);
      await see(late ? s.campaign.movesSaved(2) : s.review.starSolved);
      if (late) {
        await shot('two-saved');
        await press(s.review.legendPlayed, true);
        await see(s.review.missedMate(5));
        await press(s.review.legendBest, true);
        await see(s.campaign.movesSaved(2));
        if (language === 'ko') {
          await press(s.review.drillShow);
          await see(s.review.missedMate(5));
          await shot('late-review');
          await press(s.review.close, true);
          await press(practice, true);
          await see(s.review.starGoal(5));
          await tap(10); await tap(6);
          await see(s.campaign.movesSaved(2));
        }
      }
      assert.deepEqual(await read(), first);
      await press(s.campaign.oneCloser(5));
    } else {
      await press(s.campaign.retryBest(5), true);
      await see(s.campaign.beatBest(6, 5));
      await foxOpening(opening);
      await chooseFox();
      await shot('photo');
      await press(s.shareCard.close);
      await press(s.skins.photo + ' · ★ 6/6', true);
      await see(s.skins.names.mech + ' · 6/6');
      const retry = s.stickers.sameSetup + ' · 6 → 5';
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), retry));
      await press(s.skins.names.fox, true);
      await page.evaluate(() => { Math.random = () => 0.9; });
      await press(retry, true);
    }
    await see(s.battle.movesUsed(0) + ' / 5');
    await see(s.campaign.beatBest(6, 5));
    await foxOpening(opening);
    if (!drill) assert.equal(new URL(page.url()).searchParams.get('entry'), 'photo-record');
    assert.deepEqual(await read(), first);
    await withFixedMoves(() => play(false));
    await see(s.campaign.bestChange(6, 5));
    await see(s.campaign.movesSaved(1));
    if (drill) await see(s.review.practicedWin);
    await shot('improved');
    // 같은 수순에서 넷째 수에는 메이트가 없다. 다음 목표만 제안한다.
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), s.review.starDrill));
    const won = await read();
    if (drill) assert.equal(won.highlights[0].practiced, true);
    assert.deepEqual(won.photoRecords, { fox: { stage: 5, order: 'NBQKR', best: 5 } });
    for (const key of ['campaign', 'bestMoves', 'pieceSkin', 'skinFirstWins', 'photoStars']) assert.deepEqual(won[key], seed[key]);
    await press(s.campaign.retryBest(4), true);
    await see(s.campaign.beatBest(5, 4));
    await foxOpening(opening);
    // 별도 저장 예시로 4수 기록에는 3수를 요구하지 않는지 확인한다.
    await page.evaluate(saved => {
      saved.photoRecords.fox.best = 4;
      localStorage.setItem('progress:v1', JSON.stringify(saved));
    }, won);
    await chooseFox();
    await shot('short');
    await press(s.shareCard.close);
    await press(s.skins.photo + ' · ★ 6/6', true);
    await press(s.skins.names.fox, true);
    await press(s.stickers.sameSetup + ' · ' + s.campaign.bestMoves(4), true);
    await see(s.campaign.retryBest(4));
    await see(s.battle.movesUsed(0) + ' / 4');
    await foxOpening(opening);
    if (late && language === 'ko') await withFixedMoves(() => play(false, true));
    assert.deepEqual(errors, []);
    console.log('PASS', language, late ? '7 (best 6)' : improve ? '7 → 6' : '6', drill ? '→ practice → familiar' : '→ same board → reload', '→ 5 → target 4');
  } catch (error) {
    await shot('failure');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-500));
    throw error;
  } finally {
    await context.close();
  }
}
try {
  const selected = process.argv.slice(3).filter(arg => !['--drill', '--improve', '--late', '--crown'].includes(arg));
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (let i = 0; i < languages.length; i += 2) await Promise.all(languages.slice(i, i + 2).map(language => check(language)));
  if (late && languages.includes('ko')) await check('ko', true);
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
