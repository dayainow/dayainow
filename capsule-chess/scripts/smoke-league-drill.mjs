// node --import ./scripts/register-ts.mjs scripts/smoke-league-drill.mjs http://localhost:8081 [--continue-only | --shuffle-practice | --retry-point | --mate-revenge | --finish-revenge | --repeat-move | --reminder] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';
import { checkWinningMove } from './lib/winning-move.mjs';
import { drillComparison } from './lib/drill-comparison.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const fullGame = process.env.EXPO_PUBLIC_FULL_GAME === '1';
const out = 'release/candidate/screenshots' + (fullGame ? '/full' : '');
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const stageFour = { campaign: { 1: 3, 2: 3, 3: 3 }, shiny: {}, pieceSkin: 'fox', skinFirstWins: {} };
const firstRun = { ...stageFour, campaign: { ...stageFour.campaign, 4: 3 } };
const firstWin = { ...firstRun, campaign: { ...firstRun.campaign, 5: 3 }, skinFirstWins: { fox: 5 } };
const collection = { ...firstWin, shiny: { 5: true } };
const practiceSeed = {
  ...firstRun, campaign: { ...firstRun.campaign, 5: 2 }, bestMoves: { 5: 15 },
  rivals: { 5: { wins: 3, draws: 0, losses: 0, last: 'win', shuffle: false, streak: 3, crowned: true } },
};
const mate = { stage: 4, loss: [[19, 14], [24, 19], [21, 10], [10, 1]], solution: [10, 7] };
const special = {
  mate,
  mastered: { ...mate, seed: firstRun },
  tied: { stage: 5, loss: [[15, 10], [19, 14], [21, 12], [18, 14]], solution: [18, 12] },
  promotion: { stage: 4, loss: [[21, 10], [18, 13], [13, 7], [24, 18]], solution: [7, 1] },
};

async function check(language, route = 'league') {
  const repeatMove = route.startsWith('move-');
  const reminder = route.startsWith('reminder');
  const medal = reminder && route !== 'reminder';
  const practice = route.startsWith('practice-');
  const finishFirst = route === 'finish-revenge' || route === 'practice-finish' || route === 'finish-help';
  const helped = route === 'mate-help' || route === 'finish-help';
  const repeatMate = finishFirst || helped || route === 'mate-revenge' || route === 'practice-revenge';
  const instant = route === 'practice-finish' || route === 'practice-mate' || route === 'practice-revenge';
  const replay = ['practice-loss', 'practice-draw', 'practice-fork'].includes(route);
  const shuffle = route === 'shuffle' || practice || medal || route === 'move-shuffle' || route === 'move-practice';
  const resume = route === 'continue' || route === 'move-continue';
  const scenario = (repeatMate || reminder) && !shuffle ? mate : special[route];
  const missed = instant || scenario === mate || route === 'mastered';
  const stage = scenario?.stage ?? 5;
  const seed = medal ? { ...practiceSeed, shiny: { 1: true }, pieceSkin: 'mech',
    skinFirstWins: { dragon: 1, fox: 5, mech: 2, classic: 3, stellar: 4, grove: 1 }, photoStars: ['dragon'],
  } : scenario?.seed ?? (practice ? practiceSeed : stage === 4 ? stageFour : scenario || resume ? firstRun : {
    ...collection, rivals: { 5: { wins: 3, draws: 0, losses: 0, last: 'win', shuffle: false, streak: 3, crowned: true } },
  });
  const s = dictionaries[language];
  const { review, rivalry } = s;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const touch = practice || repeatMate || reminder || repeatMove;
  const { see, tap, press } = puzzlePage(page, { touch });
  const shot = async name => {
    await wait(name === 'won' || name === 'comeback' ? 1550 : 400);
    await page.screenshot({ path: `${out}/league-drill-${route === 'league' ? '' : route + '-'}${name}-${language}.png` });
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const shuffleLink = '✦ ' + s.stickers.rematch;
  const reachable = async labels => {
    const missing = await page.evaluate(labels => labels.filter(label =>
      ![...document.querySelectorAll('[role="button"]')].some(button => {
        if (button.getAttribute('aria-label') !== label && button.innerText.trim() !== label) return false;
        const r = button.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight &&
          button.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      })), labels);
    assert.deepEqual(missing, [], language + ' off screen: ' + missing);
  };
  const checkChoices = () => reachable([rivalry.revenge, shuffleLink, s.stickers.back, review.open,
    stage === 4 || fullGame ? s.stickers.next : s.demo.nextCapsule,
    stage === 4 ? s.shareCard.share : s.shareCard.shareBadge]);
  const checkRecord = async (wins, streak, last, expected) => {
    const saved = await read();
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(saved[key], value, key);
    assert.deepEqual(saved.rivals[5], { wins, draws: 0, losses: 1, streak, last, shuffle, ...(!resume && { crowned: true }),
      ...(shuffle && last === 'lose' && { lostOrder: 'NRBQK' }) });
    return saved;
  };
  const loss = shuffle ? [[16, 11], [17, 12], [20, 17], [18, 12]] : [[15, 10], [16, 11], [22, 16], [23, 22]];
  const [from, to] = shuffle ? [23, 17] : [20, 10];
  const best = shuffle ? review.best(s.pieces.Q, 'd1', 'c2') : review.best(s.pieces.R, 'a1', 'a3');
  const reason = shuffle ? review.drillCapture(s.pieces.P) : review.drillPawnStop('c1');
  const { noComparison, compare } = drillComparison(page, review);
  const noPlayOn = async () => assert.ok(!await page.evaluate(labels => [...document.querySelectorAll('[role="button"]')]
    .some(el => labels.includes(el.getAttribute('aria-label')) || labels.includes(el.innerText.trim())),
  [review.playOn, review.finishDrill, review.practiceOn, review.practiceMate]));
  const play = async (moves, offset = 0, random) => {
    for (const [i, [a, b]] of moves.entries()) {
      await see(s.battle.movesUsed(offset + i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'),
      { timeout: 12000 }, shuffle ? s.daily.hint : s.campaign.hint);
      if (i === 0 && random !== undefined) await page.evaluate(value => { Math.random = () => value; }, random);
      await tap(a); await tap(b);
    }
  };
  const open = async () => {
    await press(review.drill);
    await see(review.drillTitle(4));
    await see(rivalry.practice);
    await see(review.drillGoal);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), best));
    await noComparison();
    await noPlayOn();
  };

  const expectBoard = expected =>
    page.waitForFunction(pieces => [...document.querySelectorAll('div')].some(el => {
      if (getComputedStyle(el).borderTopWidth !== '4px') return false;
      const cells = el.querySelectorAll('div[tabindex="0"]');
      const r = el.getBoundingClientRect();
      if (cells.length !== 25 || !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
      return Object.entries(pieces).every(([index, piece]) => {
        const img = cells[index].querySelector('img');
        return piece ? img?.naturalWidth > 0 && decodeURIComponent(img.src).replace(/\.[a-f0-9]{32}\.png\b/, '.png').includes('/pieces/fox/' + piece + '.png') : !img;
      });
    }), { timeout: 12000 }, expected);
  const checkSpecial = async before => {
    await press(review.drill);
    await see(missed ? review.starGoal(4) : review.drillGoal);
    await tap(scenario.solution[0]); await tap(scenario.solution[1]);
    const ends = route === 'mate' || route === 'mastered';
    await see(ends ? review.finishDrill : review.playOn);
    await shot('solved');
    assert.deepEqual(await read(), before);
    await page.evaluate(() => { Math.random = () => 0.01; });
    if (ends) {
      await press(review.finishDrill);
      await see(s.campaign.helpCapped);
      await see(rivalry.practice);
      await see(s.battle.movesUsed(4));
      await shot('won');
      await checkChoices();
      const mastered = route === 'mastered';
      assert.equal((await read()).campaign[stage], mastered ? 3 : 2);
      await see(mastered ? rivalry.afterLoss[stage - 1] : s.campaign.starTarget(9));
      await press(mastered ? shuffleLink : s.stickers.next, true);
      await see(s.battle.movesUsed(0));
      await see(s.league.opponents[mastered ? 3 : 4]);
      if (mastered) await see(s.daily.hint);
      else await expectBoard({ 3: 'bQ', 20: 'wR' });
    } else if (route === 'tied') {
      // 추천은 b2→c3이지만 공동 정답 d2→c3을 골랐다. 원래 수를 보고 있어도 이 정답을 적용한다.
      await press(review.legendPlayed, true);
      await press(review.playOn);
      await expectBoard({ 0: null, 1: 'bR', 12: 'wP', 16: 'wP', 18: null });
      await shot('reply');
      await press(s.game.undo);
      await see(s.battle.movesUsed(3));
      await see(s.battle.goal(2, 14));
      await expectBoard({ 12: 'bN', 16: 'wP', 18: 'wP' });
      assert.deepEqual(await read(), before);
    } else {
      await press(review.playOn);
      await press(s.evolution.continue);
      await expectBoard({ 0: null, 1: 'bR', 7: null });
      assert.equal((await read()).stats.evolutions, before.stats.evolutions + 1);
    }
    const after = await read();
    assert.deepEqual(after.rivals, before.rivals);
    assert.deepEqual(after.bestMoves, before.bestMoves);
  };
  const directRetry = async (retry, before) => {
    const lead = (medal ? loss : mate.loss).slice(0, 3);
    const silent = async () => assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), review.retryPoint));
    await press(retry);
    await see(s.battle.movesUsed(0));
    await silent();
    if (route === 'reminder-fork') lead[2] = [22, 10];
    await play(lead);
    const hint = medal ? s.daily.hint : s.campaign.hint;
    const ready = () => page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
      el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, hint);
    await ready();
    if (route === 'reminder-fork') {
      await expectBoard({ 10: 'bP', 17: null });
      await silent();
    } else {
      await see(review.retryPoint);
      await wait(800);
      await shot('cue');
      await reachable([hint, s.game.undo, s.game.restart]);
      assert.deepEqual(await read(), before);
      if (route === 'reminder-reset') {
        await press(s.game.restart);
        await play(lead);
        await ready();
        await silent();
      } else if (route === 'reminder-undo') {
        await press(s.game.undo);
        await play(lead.slice(-1), 2);
        await ready();
        await silent();
      } else {
        if (medal) {
          await play([[23, 17], [17, 11], [18, 13], [13, 9], [9, 3]], 3, 0.01);
          await press(s.evolution.continue);
          await see('★ 2/6');
        } else await play([mate.solution], 3);
        await see(rivalry.comeback);
        await silent();
        await shot('comeback');
        const saved = await read();
        assert.equal(saved.rivals[stage].losses, 1);
        assert.equal(saved.rivals[stage].wins, before.rivals[stage].wins + 1);
        assert.equal(saved.highlights[0].practiced, undefined);
        assert.equal(saved.pieceSkin, before.pieceSkin);
        if (!medal) assert.equal(saved.campaign[stage], 3);
        else {
          assert.deepEqual(saved.campaign, before.campaign);
          assert.deepEqual(saved.skinFirstWins, before.skinFirstWins);
          assert.deepEqual(saved.photoStars, ['dragon', 'fox']);
        }
        return;
      }
    }
    assert.deepEqual(await read(), before);
  };

  const repeatFinish = async before => {
    const lead = shuffle ? [[15, 10], [17, 11], [11, 7], [23, 11]] : mate.loss.slice(0, 3);
    const [a, b] = shuffle ? [7, 3] : mate.solution;
    const turn = lead.length + 1;
    await shot('lost');
    await reachable([review.drill, shuffle ? s.stickers.sameSetup : rivalry.revenge, review.open]);
    await press(review.drill);
    await see(review.starGoal(turn));
    await tap(a); await tap(b);
    await see(shuffle ? review.practiceMate : review.finishDrill);
    await shot('solved');
    await reachable([rivalry.revenge, review.drillShow]);
    assert.deepEqual(await read(), before);
    if (finishFirst) {
      await press(shuffle ? review.practiceMate : review.finishDrill);
      if (shuffle) await press(s.evolution.continue);
      await see(shuffle ? review.practiceWon : s.campaign.helpCapped);
      await see(rivalry.practice);
      await shot('practice');
      await reachable([rivalry.revenge, review.open]);
      const practiceResult = await read();
      if (shuffle) assert.deepEqual(practiceResult, before);
      else {
        assert.equal(practiceResult.campaign[stage], 2);
        for (const key of ['rivals', 'bestMoves', 'highlights', 'skinFirstWins', 'pieceSkin'])
          assert.deepEqual(practiceResult[key], before[key], key);
      }
      before = practiceResult;
    }
    await press(rivalry.revenge, finishFirst);
    await see(s.battle.movesUsed(0));
    await play(lead, 0, shuffle ? 0.01 : 0.9);
    await see(review.familiar);
    await wait(800);
    await shot('familiar');
    assert.deepEqual(await read(), before);
    if (helped) {
      // 한 수 물려 같은 배치로 돌아와도 연습 성공으로 기록하지 않는다.
      await press(s.game.undo);
      await see(s.battle.movesUsed(turn - 2));
      await play(lead.slice(-1), turn - 2);
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.campaign.hint);
      assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), review.familiar));
      await press(s.campaign.hint);
      await see(s.campaign.hintPiece);
    }
    await tap(a); await tap(b);
    if (shuffle) await press(s.evolution.continue);
    await see(helped ? rivalry.comeback : review.practicedComeback);
    await shot('comeback');
    await reachable([review.winningMove, review.finishPuzzle]);
    if (!shuffle) await reachable([s.stickers.next, review.open, s.stickers.back, s.shareCard.share]);
    const saved = await read();
    assert.equal(saved.rivals[stage].wins, before.rivals[stage].wins + 1);
    assert.equal(saved.rivals[stage].losses, 1);
    assert.equal(saved.highlights[0].practiced, helped ? undefined : true);
    assert.equal(saved.highlights[0].shuffle, shuffle);
    assert.equal(saved.pieceSkin, 'fox');
    if (shuffle) assert.deepEqual(saved.campaign, before.campaign);
    else assert.equal(saved.campaign[stage], helped ? 2 : 3);
    await press(review.winningMove, true);
    await see(review.winningMove);
    await press(review.close);
    await see(helped ? rivalry.comeback : review.practicedComeback);
    await press(review.finishPuzzle, true);
    await see(s.daily.mateIn(1));
    assert.deepEqual(await read(), saved);
  };
  const playOn = async before => {
    await press(review.playOn);
    // 4번째 수 a1→a3를 두고 레드의 나이트가 b5→a3로 룩을 잡는다.
    await expectBoard({ 20: null, 1: null, 10: 'bN' });
    await see(s.battle.movesUsed(4));
    await see(s.battle.goal(2, 13));
    await shot('reply');
    await play([[17, 11]], 4);
    await see(s.battle.movesUsed(5));
    assert.deepEqual(await read(), before);
    await play([[21, 12], [23, 21], [21, 9]], 5);
    await see(s.campaign.helpCapped);
    await see(rivalry.practice);
    await see(s.battle.movesUsed(8));
    await see(s.campaign.starTarget(11));
    const saved = await read();
    assert.deepEqual(saved.campaign, { ...firstRun.campaign, 5: 2 });
    for (const key of ['rivals', 'pieceSkin', 'skinFirstWins', 'shiny', 'bestMoves']) assert.deepEqual(saved[key], before[key], key);
    await shot('won');
    await checkChoices();
    return saved;
  };

  const metrics = async (rematch, won) => {
    const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
    if (process.env.EXPO_PUBLIC_PLAYTEST === '1') assert.ok(sample, 'Missing playtest metrics');
    if (!sample) return;
    assert.equal(sample.skins.fox.games, rematch ? 2 : 1);
    assert.equal(sample.revengeMoves, Number(rematch));
    assert.equal(sample.comebackWins, Number(won));
    assert.equal(sample.shuffleWins, Number(won));
    for (const key of ['leagueWins', 'nextMoves', 'shuffleMoves', 'retryMoves']) assert.equal(sample[key], 0, key);
  };
  const practiceReply = async manual => {
    if (manual) {
      await press(review.open);
      await see(review.practiceHere);
      await shot('point');
      await press(review.practiceHere);
      await see(review.shufflePractice);
      await see(s.battle.movesUsed(3));
      await expectBoard({ 23: 'wQ', 17: 'bP', 18: 'wP' });
      // 복기의 추천 수가 이미 표시돼서 힌트 버튼은 비활성화된 상태다.
      await see(s.campaign.hintPiece);
      await tap(23);
      await see(s.campaign.hintTarget);
      await tap(17);
    } else {
      await open();
      await tap(23); await tap(17);
      await see(review.practiceOn);
      await shot('solved');
      await reachable([review.practiceOn, review.drillShow, rivalry.revenge]);
      await press(review.practiceOn);
    }
    // 네 번째 수로 폰을 잡고 레드가 a5→b3으로 응수한 직후다.
    await see(review.shufflePractice);
    await see(s.battle.movesUsed(4));
    await expectBoard({ 0: null, 1: 'bR', 11: 'bN', 12: 'bP', 17: 'wQ', 18: 'wP', 23: null, 24: 'wK' });
    await shot('reply');
    await reachable([s.daily.hint, s.game.undo, review.realMatch]);
  };
  const repeatTurningMove = async () => {
    const before = await read();
    const hint = shuffle ? s.daily.hint : s.campaign.hint;
    const noBadge = async () => assert.ok(!await page.evaluate(
      text => document.body.innerText.includes(text), review.repeatedMove));
    let progress = before;
    if (route === 'move-practice') {
      await page.evaluate(() => { Math.random = () => 0.01; });
      await practiceReply(false);
      await noBadge();
      await press(review.realMatch);
    } else {
      await open();
      await tap(from); await tap(to);
      await see(reason);
      if (resume) {
        await page.evaluate(() => { Math.random = () => 0.01; });
        progress = await playOn(before);
      }
      await press(rivalry.revenge, resume);
    }
    await play(loss.slice(0, 3), 0, 0.9);
    await see(review.familiar);
    await noBadge();
    await shot('familiar');
    await play([[from, to]], 3, 0.01);
    await expectBoard(shuffle ? { 0: null, 11: 'bN', 17: 'wQ', 23: null } : { 20: null, 1: null, 10: 'bN' });
    await see(review.repeatedMove);
    await wait(850);
    await reachable([hint, s.game.undo, s.game.restart]);
    assert.ok(await page.evaluate((text, piece) => {
      const badge = [...document.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === text);
      const img = badge?.querySelector('img');
      if (!img?.naturalWidth || !decodeURIComponent(img.src).includes('/pieces/fox/' + piece + '.')) return false;
      const r = badge.getBoundingClientRect();
      const bar = badge.parentElement;
      return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.height < 22 &&
        bar.scrollWidth <= bar.clientWidth && bar.children[1].getBoundingClientRect().width >= 40;
    }, review.repeatedMove, shuffle ? 'wQ' : 'wR'), language + ' practice badge');
    await shot('repeated');
    assert.deepEqual(await read(), progress);
    if (route === 'move-undo') {
      await press(s.game.undo);
      await see(s.battle.movesUsed(3));
      await noBadge();
      await play([[from, to]], 3);
      await expectBoard({ 20: null, 1: null, 10: 'bN' });
      await noBadge();
    }
    await play([[17, 11]], 4);
    await see(s.battle.movesUsed(5));
    await noBadge();
    await play(shuffle ? [[18, 13], [13, 9], [9, 3]] : [[21, 12], [23, 21], [21, 9]], 5);
    if (shuffle) await press(s.evolution.continue);
    const assisted = route === 'move-undo';
    await see(assisted ? rivalry.comeback : review.practicedComeback);
    const after = await read();
    assert.equal(after.rivals[stage].wins, before.rivals[stage].wins + 1);
    assert.equal(after.highlights[0].practiced, undefined);
    assert.equal(after.pieceSkin, before.pieceSkin);
    if (shuffle) assert.deepEqual(after.campaign, before.campaign);
    else assert.equal(after.campaign[stage], 3);
    const turn = review.practiceTurn(4);
    const middle = shuffle ? 'd1 → c2' : 'a1 → a3';
    const finish = shuffle ? 'e4 → d5' : 'b1 → e4';
    const start = shuffle ? { 17: 'bP', 23: 'wQ' } : { 20: 'wR', 10: null, 16: 'bP' };
    const landed = shuffle ? { 17: 'wQ', 23: null, 0: 'bN' } : { 20: null, 10: 'wR', 1: 'bN' };
    if (assisted) {
      await press(review.winningMove, true);
      await see(finish);
      assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), turn));
      await press(review.close);
      return;
    }
    await shot('won');
    await reachable([turn, review.finishPuzzle, review.open]);
    await press(turn, true);
    await see(middle);
    await expectBoard(landed);
    await reachable([turn, review.winningMove, s.tactics.before, s.tactics.after, review.close]);
    await shot('practice-replay');
    await press(s.tactics.before);
    await expectBoard(start);
    await press(s.tactics.after);
    await expectBoard(landed);
    await press(review.winningMove, true);
    await see(finish);
    await press(s.tactics.after);
    await expectBoard(shuffle ? { 9: null, 3: 'wQ' } : { 21: null, 9: 'wQ' });
    await shot('finish-replay');
    await press(turn, true);
    await see(middle);
    await press(review.close);
    await see(review.practicedComeback);
    await press(review.finishPuzzle, true);
    await see(s.daily.mateIn(1));
    await expectBoard(shuffle ? { 9: 'wP' } : { 21: 'wQ' });
    await press(review.watchWin);
    await see(finish);
    await press(review.close);
    await see(review.practicedComeback);
    assert.deepEqual(await read(), after);
  };
  const retryPoint = async (before, attempt) => {
    const label = review.drillTitle(4);
    await see(rivalry.practice);
    await see(label);
    await shot('retry-' + attempt);
    await reachable([label, rivalry.revenge, s.stickers.again, s.campaign.list, review.open]);
    if (route === 'practice-fork') {
      await press(review.open);
      // 분석이 끝나면서 닫기 버튼이 위로 이동하므로 새 수순의 승부처가 표시된 뒤 닫는다.
      await see(review.practiceHere);
      await shot('changed-line');
      await press(review.close, true);
      await see(label);
    }
    await press(label);
    await see(review.shufflePractice);
    await see(review.drillGoal);
    await see(s.battle.movesUsed(3));
    // 원래 네 번째 수 직전의 모든 기물과 빈칸을 확인한다.
    const board = [
      'bN', 'bR', 'bB', 'bQ', 'bK',
      'bP', 'bP', null, null, 'bP',
      null, null, 'bP', null, null,
      'wP', null, 'bP', 'wP', 'wP',
      null, 'wR', 'wB', 'wQ', 'wK',
    ];
    await expectBoard(board);
    await shot('restored-' + attempt);
    await reachable([s.daily.hint, s.game.undo, review.realMatch]);
    assert.deepEqual(await read(), before);
    await metrics(false, false);
    if (route === 'practice-fork') {
      await press(s.daily.hint);
      await see(s.campaign.hintPiece);
    }
    await page.evaluate(() => { Math.random = () => 0.01; });
    await tap(23); await tap(17);
    await see(s.battle.movesUsed(4));
    await expectBoard({ 0: null, 11: 'bN', 12: 'bP', 17: 'wQ', 23: null });
  };
  const practiceShuffle = async before => {
    const manual = route === 'practice-manual';
    await metrics(false, false);
    await page.evaluate(() => { Math.random = () => 0.01; });
    if (instant) {
      await press(review.drill);
      await see(review.drillTitle(5));
      await tap(7); await tap(3);
      await see(review.practiceMate);
      await shot('solved');
      await press(review.practiceMate);
    } else await practiceReply(manual || route === 'practice-fork');
    assert.deepEqual(await read(), before);
    if (manual) {
      await press(s.game.undo);
      await see(s.battle.movesUsed(3));
      await expectBoard({ 23: 'wQ', 17: 'bP', 18: 'wP' });
      await press(review.realMatch);
    } else {
      if (route === 'practice-fork') {
        await press(s.game.undo);
        await see(s.battle.movesUsed(3));
        await press(s.game.undo);
        await see(s.battle.movesUsed(2));
        // 다른 세 번째 수를 두면 뒤바뀐 네 번째 수 직전의 판에는 bP가 c2가 아닌 a3에 있다.
        await play([[22, 10], [23, 11]], 2, 0.9);
        await see(s.campaign.failed);
        await retryPoint(before, 1);
      } else if (route === 'practice-draw') {
        for (const attempt of [1, 2]) {
          await play([[17, 16], [16, 17], [17, 16], [16, 17]], 4);
          await see(s.endings.repetition);
          await see(s.battle.movesUsed(8));
          await retryPoint(before, attempt);
        }
      } else if (route === 'practice-loss') {
        await play([[15, 10], [17, 11]], 4, 0.9);
        await see(s.campaign.failed);
        await retryPoint(before, 1);
      }
      if (!instant) await play([[17, 11], [18, 13], [13, 9], [9, 3]], 4);
      await press(s.evolution.continue);
      await see(review.practiceWon);
      assert.ok(!await page.evaluate(labels => [...document.querySelectorAll('[role="button"]')]
        .some(el => labels.includes(el.getAttribute('aria-label'))), [review.winningMove, review.finishPuzzle]));
      await see(s.battle.movesUsed(instant ? 5 : 8));
      await see(rivalry.practice);
      await shot('result');
      assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), review.drillTitle(instant ? 5 : 4)));
      await reachable([rivalry.revenge, s.stickers.again, s.campaign.list, review.open]);
      assert.deepEqual(await read(), before, 'Practice must not change progress, even after promotion');
      await metrics(false, false);
      await press(rivalry.revenge, true);
    }
    await see(s.stickers.rematch);
    await see(rivalry.afterLoss[stage - 1]);
    await see(s.battle.movesUsed(0));
    await expectBoard({ 0: 'bN', 1: 'bR', 3: 'bQ', 20: 'wN', 21: 'wR', 22: 'wB', 23: 'wQ', 24: 'wK' });
    assert.deepEqual(await read(), before);
    await metrics(false, false);
    if (route !== 'practice-win' && route !== 'practice-loss') return;
    await play([[15, 10], [17, 11], [11, 7], [23, 11], [7, 3]]);
    await press(s.evolution.continue);
    await see(rivalry.comeback);
    await see(s.stickers.upgraded);
    await shot('comeback');
    const after = await checkRecord(4, 1, 'win', { campaign: before.campaign, bestMoves: before.bestMoves,
      pieceSkin: 'fox', skinFirstWins: { fox: 5 }, shiny: { 5: true } });
    assert.equal(after.stats.evolutions, (before.stats?.evolutions ?? 0) + 1);
    await checkWinningMove({ page, s, see, press, tap, shot, read }, true);
    await metrics(true, true);
  };

  try {
    await page.setViewport({ width: 320, height: 568, isMobile: touch, hasTouch: touch });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, seed) => {
      Math.random = () => 0.9;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({ onboarded: true, guideDone: true, ...seed }));
    }, language, seed);
    await page.goto(base + '/campaign/' + stage + '?entry=' + (medal ? 'medal&skin=fox' : shuffle ? 'album' : 'skins'), { timeout: 60000 });
    // 첫 웹 번들 로딩은 수를 두고 응답을 기다리는 시간과 분리한다.
    await page.waitForFunction(text => document.body.innerText.includes(text), { timeout: 60000 }, s.battle.movesUsed(0));
    if (shuffle) {
      assert.ok(!await page.evaluate(() => document.body.innerText.includes('★')), 'No star goal in shuffle');
    } else if (stage === 5) {
      // 두 자리 목표와 팀 이름, 둔 수가 작은 화면에서도 한 줄에 있어야 한다.
      const onOneLine = await page.evaluate(label => {
        const tag = [...document.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === label);
        return tag && [...tag.parentElement.children].every(el => {
          const r = el.getBoundingClientRect();
          return r.height < 28 && r.left >= 0 && r.right <= innerWidth;
        });
      }, s.battle.goalHint(3, 11));
      assert.ok(onOneLine, language + ' two-digit goal');
    }
    if (instant) {
      await play([[15, 10], [17, 11], [11, 7], [23, 11]], 0, 0.01);
      await play([[10, 6], [18, 13], [22, 14], [24, 18]], 4, 0.9);
    } else await play(scenario?.loss ?? loss);
    await see(missed ? review.missedMate(instant ? 5 : 4) : review.turningPoint(4));
    const retry = shuffle ? s.stickers.sameSetup : rivalry.revenge;
    await see(retry);
    if (reminder) {
      await directRetry(retry, await read());
      assert.deepEqual(errors, []);
      console.log('PASS', language, route);
      return;
    }
    if (repeatMove) {
      await repeatTurningMove();
      assert.deepEqual(errors, []);
      console.log('PASS', language, route, 'non-mate practice → repeat in rematch');
      return;
    }
    if (repeatMate) {
      await repeatFinish(await read());
      assert.deepEqual(errors, []);
      console.log('PASS', language, route, helped ? 'undo + hint → ordinary comeback' : 'missed mate → practice → same turn → practiced win → replay and puzzle');
      return;
    }
    if (practice) {
      if (replay) assert.ok(!await page.evaluate(label => document.body.innerText.includes(label), review.drillTitle(4)));
      await practiceShuffle(await checkRecord(3, 0, 'lose', { ...firstRun, campaign: seed.campaign }));
      assert.deepEqual(errors, []);
      console.log('PASS', language, route, 'shuffle practice → same layout rematch');
      return;
    }
    if (scenario) {
      await checkSpecial(await read());
      assert.deepEqual(errors, []);
      console.log('PASS', language, route, 'solution → continue');
      return;
    }
    await shot('lost');
    const before = await checkRecord(resume ? 0 : 3, 0, 'lose', resume ? firstRun : collection);
    await open();
    await shot('practice');
    if (language === 'ko') {
      await tap(loss[3][0]); await tap(loss[3][1]);
      await see(review.drillMiss);
      await noComparison();
      await noPlayOn();
      await press(review.drillAgain);
      await press(s.daily.hint);
      await see(s.campaign.hintPiece);
      await tap(from);
      await see(s.campaign.hintTarget);
      await tap(to);
      await see(reason);
      await press(review.drillShow);
      await see(review.step(6, 8));
      await see(best);
      await press(review.close, true);
      await see(retry);
      assert.deepEqual(await read(), before);
      await open();
    }
    await tap(from); await tap(to);
    await compare(reason, shuffle ? 'd5 → d1' : 'b2 → c1', shot);
    if (shuffle) await see(review.practiceOn);
    assert.deepEqual(await read(), before);
    await page.evaluate(() => { Math.random = () => 0.01; });
    const beforeRevenge = resume ? await playOn(before) : before;
    await press(rivalry.revenge, resume);
    await see(rivalry.afterLoss[stage - 1]);
    await see(s.league.opponents[4]);
    if (shuffle) {
      // 연습 뒤 AI 난수가 바뀌어도 설욕전의 배치는 원래 판(0.9)과 같다.
      await expectBoard({ 0: 'bN', 1: 'bR', 3: 'bQ', 20: 'wN', 21: 'wR', 22: 'wB', 23: 'wQ', 24: 'wK' });
    }
    if (resume) {
      await see(s.battle.movesUsed(0));
      await see(s.battle.goal(3, 11));
      await expectBoard({ 1: 'bN', 3: 'bQ', 10: null, 16: 'wP', 20: 'wR', 23: 'wQ' });
      await shot('revenge');
    }
    assert.deepEqual(await read(), beforeRevenge);
    const win = shuffle ? [[15, 10], [17, 11], [11, 7], [23, 11], [7, 3]] : [[16, 11], [11, 7], [21, 12], [7, 3]];
    await play(language === 'ko' ? win : win.slice(0, 1));
    if (language === 'ko') {
      await press(s.evolution.continue);
      await see(rivalry.comeback);
      if (resume) await see('★★☆ → ★★★');
      const saved = await checkRecord(resume ? 1 : 4, 1, 'win', resume ? firstWin : collection);
      assert.deepEqual(saved.bestMoves, shuffle ? beforeRevenge.bestMoves : { 5: 4 });
      assert.deepEqual(saved.highlights, [{ stageId: 5, shuffle, from: 7, to: 3,
        ...(shuffle ? { openingOrder: 'NRBQK', setupBest: 5 } : {}),
        position: shuffle ? 'r.bqkppPppPQ....P.PPNRB.K' : 'r.bqkppPppn.N..P.PPPR.BQK' }]);
      await shot('comeback');
      await checkWinningMove({ page, s, see, press, tap, shot, read }, true);
    } else {
      await see(s.battle.movesUsed(1));
      assert.deepEqual(await read(), beforeRevenge);
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, route, 'loss → drill →', resume ? 'two stars → revenge' : 'revenge', language === 'ko' ? '→ win' : '');
  } catch (error) {
    await shot('fail');
    console.error(language, page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-550));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const args = process.argv.slice(3);
  const selected = args.filter(arg => !arg.startsWith('--'));
  const languages = selected.length ? selected : Object.keys(dictionaries);
  const routes = args.includes('--reminder') ? ['reminder', 'reminder-medal']
    : args.includes('--repeat-move') ? ['move-league', 'move-shuffle']
    : args.includes('--finish-revenge') ? ['finish-revenge', 'practice-finish']
    : args.includes('--mate-revenge') ? ['mate-revenge'] : args.includes('--retry-point') ? ['practice-loss'] : args.includes('--shuffle-practice') ? ['practice-win']
    : args.includes('--continue-only') ? ['continue'] : ['league', 'continue'];
  for (const route of routes) {
    for (const language of languages) await check(language, route);
  }
  if (routes.includes('league') && languages.includes('ko')) await check('ko', 'shuffle');
  if (languages.includes('ko')) {
    const extra = routes.includes('reminder') ? ['reminder-fork', 'reminder-undo', 'reminder-reset']
      : routes.includes('move-league') ? ['move-continue', 'move-practice', 'move-undo']
      : routes.includes('finish-revenge') ? ['finish-help']
      : routes.includes('mate-revenge') ? ['mate-help', 'practice-revenge'] : routes.includes('practice-loss') ? ['practice-fork', 'practice-draw'] : routes.includes('practice-win')
      ? ['practice-mate', 'practice-manual', 'practice-loss', 'practice-draw'] : Object.keys(special);
    for (const route of extra) await check('ko', route);
  }
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
