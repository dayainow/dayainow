// node --import ./scripts/register-ts.mjs scripts/smoke-ranked-next.mjs http://localhost:8081 ko en
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { opponentFor, ratingChange, tierFor } from '../src/game/ranked.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';
import { drillComparison } from './lib/drill-comparison.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

// 승급 가능한 10번째 판과 점수 변동 폭이 줄어드는 11번째 판.
async function check(language, route = 'next') {
  const revenge = route === 'revenge';
  const viaLobby = route === 'lobby' || (revenge && language === languages[0]);
  const win = route === 'gold';
  const rating = win ? 1099 : 899;
  const initial = {
    rating, games: 9, wins: 5, losses: 4, draws: 0, peak: rating,
    season: '2026-10', seasonPeak: rating, pastSeasons: {},
  };
  const first = opponentFor(rating, () => 0.01).rating;
  const after = rating + ratingChange(rating, first, win ? 'win' : 'loss', initial.games);
  const second = revenge ? first : opponentFor(after, () => 0.99).rating;
  const played = { ...initial, rating: after, games: 10, ...(win ? { wins: 6, peak: after, seasonPeak: after } : { losses: 5 }) };
  if (revenge) played.lastDefeat = { opponent: first, repeated: false };
  const { ranked: s, rivalry, review, evolution, daily, campaign, pieces } = dictionaries[language];
  const width = route === 'lobby' ? 390 : 320;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const { see, press, tap } = puzzlePage(page);
  const tier = rating => s.tiers[tierFor(rating).id];
  const prefix = win || revenge ? route + '-' : '';
  const shot = name => page.screenshot({ path: `${out}/ranked-${prefix}${name}-${language}-${width}.png` });
  const progress = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const record = async expected => {
    assert.deepEqual((await progress()).ranked, expected);
  };
  const absent = async label => assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), label), label);
  const opponent = async rating => {
    await see(s.opponentName(tier(rating)));
    await see(String(rating));
  };
  const preview = async (rating, label, name, rematch = false) => {
    await see(rematch ? rivalry.revenge : s.nextOpponent);
    await see(label);
    await opponent(rating);
    assert.ok(!await page.evaluate(text => document.body.innerText.split('\n').includes(text), rematch ? s.nextOpponent : rivalry.revenge));
    await new Promise(resolve => setTimeout(resolve, 400));
    await shot(name);
  };
  const start = async (button, label, rating) => {
    await press(button);
    // 창이 사라지는 동안 직전 승패가 무승부로 바뀌지 않아야 한다.
    assert.ok(!await page.evaluate(draw => document.body.innerText.includes(draw), s.draw));
    // 결과 창이 완전히 닫힌 뒤 대국 화면의 상대를 확인한다.
    await page.waitForFunction(text => !document.body.innerText.includes(text), {}, label);
    await see(s.resign);
    await opponent(rating);
  };
  const play = async moves => {
    for (const [from, to] of moves) {
      await tap(from);
      await tap(to);
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
  };
  const winByEvolution = async before => {
    // AI가 첫 번째 합법 수를 두면 4수째 폰이 진화하면서 체크메이트가 된다.
    await page.evaluate(() => { Math.random = () => 0.01; });
    await play([[16, 11], [11, 7], [21, 12]]);
    await record(before);
    await page.evaluate(() => { Math.random = () => 0.99; });
    await tap(7);
    await tap(3);
    await press(evolution.continue);
  };
  const drillShot = async name => {
    await new Promise(resolve => setTimeout(resolve, 400));
    await shot('drill-' + name);
  };
  const best = review.best(pieces.Q, 'c2', 'b2');
  const reason = review.drillCapture(pieces.P);
  const { noComparison, compare } = drillComparison(page, review);
  const originalReview = async () => {
    await see(review.turningPoint(3));
    await see(review.played(pieces.Q, 'c2', 'd3'));
    await see(best);
    await see(review.step(4, 6));
  };
  const openDrill = async () => {
    await press(review.drill);
    await see(review.drillTitle(3));
    await see(review.drillGoal);
    await absent(best);
    await absent(campaign.hintTarget);
    await noComparison();
  };
  const solveDrill = async () => {
    await openDrill();
    await drillShot('fresh');
    if (viaLobby) {
      // 대국에서 둔 퀸과, 같은 폰을 잡지만 최선은 아닌 비숍을 구별한다.
      await tap(17);
      await tap(13);
      await see(review.drillMiss);
      await see(review.playedMated);
      await noComparison();
      await drillShot('miss');
      await press(review.drillAgain);
      await see(review.drillGoal);
      await tap(22);
      await tap(16);
      await see(review.drillCloser);
      await noComparison();
      await press(review.drillAgain);
      await see(review.drillGoal);
      await press(daily.hint);
      await see(campaign.hintPiece);
    }
    await tap(17);
    if (viaLobby) {
      await see(campaign.hintTarget);
      await drillShot('hint');
    }
    await tap(16);
    await compare(reason, 'b2 → c1', drillShot);
    await absent(review.playOn);
    await absent(review.finishDrill);
  };

  try {
    await page.setViewport({ width, height: route === 'lobby' ? 844 : 568 });
    await page.evaluateOnNewDocument((language, ranked) => {
      const Original = Date;
      window.Date = class extends Original {
        constructor(...args) { super(...(args.length ? args : [2026, 9, 1, 12])); }
      };
      if (localStorage.getItem('progress:v1')) {
        Math.random = () => 0.99;
        return;
      }
      Math.random = () => 0.01;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, pieceSkin: 'fox', ranked,
      }));
    }, language, initial);
    await page.goto(base + '/ranked');
    const gain = ratingChange(initial.rating, first, 'win', initial.games);
    const promotion = s.ifPromoted(tier(initial.rating + gain), gain);
    await preview(first, promotion, 'lobby');
    await record(initial);

    // 시작 직전 난수를 바꿔 미리 본 상대가 다시 뽑히지 않는지 확인한다.
    await page.evaluate(() => { Math.random = () => 0.99; });
    await start(s.start, promotion, first);
    if (win) {
      await winByEvolution(initial);
      await see(s.tierUp(s.tiers.gold));
      await see(s.shuffleUnlocked);
    } else if (revenge) {
      // 같은 800점 상대에게 기권한 경우와 달리, 실제 패배 뒤에는 설욕전을 예고한다.
      await play([[17, 12], [23, 17], [17, 13]]);
      await see(s.loss);
    } else {
      await press(s.resign);
      await record(initial);
      await press(s.resignConfirm);
    }
    await see(s.change(initial.rating, after));
    const nextGain = ratingChange(after, second, 'win', initial.games + 1);
    const projection = s.ifWin(after + nextGain, nextGain);
    await preview(second, projection, 'result', revenge);
    await record(played);
    const beforeReview = await progress();
    if (!revenge) await absent(review.drill);

    await page.evaluate(roll => { Math.random = () => roll; }, revenge ? 0.5 : 0.01);
    if (revenge && viaLobby) {
      await openDrill();
      await press(review.close, true);
      await see(s.change(rating, after));
      await see(projection);
      await see(rivalry.revenge);
      await opponent(second);
      assert.deepEqual(await progress(), beforeReview);
    }
    if (win || revenge) {
      await press(review.open);
      if (revenge) await originalReview();
      await press(review.close, true);
      await see(projection);
      await see(revenge ? rivalry.revenge : s.nextOpponent);
      await opponent(second);
    }
    if (revenge) {
      await solveDrill();
      assert.deepEqual(await progress(), beforeReview);
      if (viaLobby) {
        await press(review.drillShow);
        await originalReview();
        await drillShot('full-review');
        await press(review.close, true);
        await see(s.change(rating, after));
        await see(projection);
        await see(rivalry.revenge);
        await opponent(second);
        assert.deepEqual(await progress(), beforeReview);
      }
    }
    if (viaLobby) {
      await press(s.lobby);
      await see(s.start);
      await preview(second, projection, 'return', revenge);
      if (revenge) {
        // 새로 추첨했다면 1000점 상대가 나올 난수로 앱을 다시 연다.
        await page.reload();
        await see(s.start);
        await preview(second, projection, 'reload', true);
        await record(played);
      }
    }
    // 첫 언어는 로비 재진입, 나머지는 연습 성공 화면에서 바로 설욕전을 시작한다.
    await start(viaLobby ? s.start : s.next, revenge && !viaLobby ? reason : projection, second);
    if (win) {
      await see(`${after} · 🔀`);
      await new Promise(resolve => setTimeout(resolve, 450));
      // 직전 판에서 퀸이 된 폰이 새 판에서 폰으로 돌아와도 피해 연출이 없어야 한다.
      assert.doesNotMatch(await page.evaluate(() => document.body.innerText), /^-\d+$/m);
      await shot('battle');
    }
    await record(played);
    if (revenge) {
      // 대사 상자는 레이아웃용 숨은 문장이 있어 타이핑 완료 표시까지 기다린다.
      await see(rivalry.challenge);
      await see('▼');
      await shot('battle');
      if (language === languages[0]) {
        await winByEvolution(played);
        const restored = after + nextGain;
        await see(rivalry.comeback);
        await see(s.change(after, restored));
        await record({ ...initial, rating: restored, games: 11, wins: 6, losses: 5 });
        const third = opponentFor(restored, () => 0.99).rating;
        const gain = ratingChange(restored, third, 'win', 11);
        await preview(third, s.ifWin(restored + gain, gain), 'comeback');
        await absent(review.drill);
      }
    }
    assert.deepEqual(errors, []);
    console.log('ranked-next OK', language, width, route, first, '→', second);
  } catch (error) {
    await shot('failed');
    console.error(language, width, errors, (await page.evaluate(() => document.body.innerText)).slice(-450));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  for (const language of languages) {
    await check(language);
    await check(language, 'revenge');
  }
  await check(languages[0], 'lobby');
  await check(languages[0], 'gold');
} finally {
  await browser.close();
}
