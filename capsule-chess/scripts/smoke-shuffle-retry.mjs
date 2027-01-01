// node --import ./scripts/register-ts.mjs scripts/smoke-shuffle-retry.mjs http://localhost:8081 [--album | --puzzle | --tiebreak | --crown | --resume] [ko en ...]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { buildStageBoard, getStage } from '../src/campaign/stages.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';
import { checkWinningMove } from './lib/winning-move.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });

async function check(language, route, recover = false, resume = false) {
  const s = dictionaries[language];
  const draw = route === 'draw' || route === 'tiebreak';
  const viaAlbum = route === 'album' || route === 'tiebreak';
  const albumPath = new URL(base + '/campaign').pathname;
  const id = draw ? 4 : 5;
  const wins = recover ? 2 : 3;
  const award = recover ? {} : { crowned: true };
  const crownButton = s.rivalry.crownTry + ' · ' + s.review.sameMatch;
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const { see, press, tap, foxOpening } = puzzlePage(page, { touch: true });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = async name => {
    // 결과 창이 나타나는 애니메이션과 대사 표시가 끝난 다음 캡처한다.
    await new Promise(resolve => setTimeout(resolve, 850));
    await page.screenshot({ path: out + '/shuffle-retry-' + name + '-' + language + '.png' });
  };
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem('progress:v1')));
  const random = seed => page.evaluate(n => { Math.random = () => n; }, seed);
  const layout = seed => buildStageBoard(getStage(id), true, () => seed).flat();
  const opening = async seed => {
    await see(s.battle.movesUsed(0));
    await foxOpening(layout(seed));
  };
  const play = async moves => {
    for (const [i, [from, to]] of moves.entries()) {
      await see(s.battle.movesUsed(i));
      await page.waitForFunction(label => [...document.querySelectorAll('[role="button"]')].some(el =>
        el.innerText.trim() === label && el.getAttribute('aria-disabled') !== 'true'), { timeout: 12000 }, s.daily.hint);
      await tap(from);
      await tap(to);
    }
  };
  const result = async (name, seed) => {
    await see(s.stickers.sameSetup);
    await page.waitForFunction((labels, rank) => {
      const buttons = [...document.querySelectorAll('[role="button"]')];
      return labels.every((label, i) => buttons.some(el => {
        if (el.getAttribute('aria-label') !== label && el.innerText.trim() !== label) return false;
        const r = el.getBoundingClientRect();
        if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight ||
          !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
        if (i !== 0) return true;
        const images = el.querySelectorAll('img');
        return images.length === 5 && rank.every((piece, j) => images[j].naturalWidth > 0 &&
          decodeURIComponent(images[j].src).replace(/\.[a-f0-9]{32}\.png\b/, '.png').includes('/pieces/fox/' + piece + '.png'));
      }));
    }, { timeout: 12000 }, [s.stickers.sameSetup, s.stickers.again, s.campaign.list, s.review.open], layout(seed).slice(-5));
    await shot(name);
    const saved = await read();
    assert.deepEqual(saved.rivals[id], {
      wins, losses: draw ? 0 : name === 'fresh' ? 2 : 1, draws: draw ? 1 : 0,
      last: draw ? 'draw' : 'lose', streak: 0, ...award, shuffle: true,
      [draw ? 'drawnOrder' : 'lostOrder']: seed === 0.9 ? 'NRBQK' : 'NBQKR',
    });
    return saved;
  };
  const showRank = async label => {
    await page.waitForFunction((label, pieces) => {
      const row = [...document.querySelectorAll('[role="button"]')].find(el => el.getAttribute('aria-label') === label);
      if (!row) return false;
      row.scrollIntoView({ block: 'center' });
      const images = row.querySelectorAll('img');
      return images.length === 6 && pieces.every((piece, i) => {
        const image = images[i + 1];
        const r = image.getBoundingClientRect();
        return image.naturalWidth > 0 && decodeURIComponent(image.src).replace(/\.[a-f0-9]{32}\.png\b/, '.png').includes('/pieces/fox/' + piece + '.png') &&
          r.left >= 0 && r.right <= innerWidth && row.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      });
    }, { timeout: 12000 }, label, layout(0.01).slice(-5));
  };
  const resumeCrown = async (progress, streak) => {
    const name = s.league.opponents[id - 1];
    const { wins, draws, losses } = progress.rivals[id];
    const score = s.rivalry.score(wins, draws, losses) + (streak === 2 ? ' · ' + s.rivalry.streak(2) : '');
    const row = [name, score, s.rivalry.crownTry, s.stickers.sameSetup].join(' · ');
    const goal = streak === 1 ? s.rivalry.crownRun(2) : s.rivalry.crownPoint;
    const pick = [name, s.stickers.rematch, goal].join(' · ');
    await page.evaluate(() => { Math.random = window.originalRandom; });
    await press(s.stickers.back);
    await page.waitForFunction(path => location.pathname === path, {}, albumPath);
    await see(s.stickers.album);
    await page.reload();
    await see(s.stickers.album);
    await press(s.stickers.rematch);
    await see(goal);
    const viaRow = draw === (streak === 2);
    if (viaRow) await showRank(row);
    await shot(route + '-resume-' + streak);
    assert.deepEqual(await read(), progress);
    await random(0.9);
    await press(viaRow ? row : pick, true);
    await see(s.battle.movesUsed(0));
    assert.equal(page.url(), base + '/campaign/' + id + '?entry=' + (viaRow ? 'crown-retry' : 'crown'));
  };
  const fromAlbum = async saved => {
    const name = s.league.opponents[id - 1];
    const score = draw ? s.rivalry.score(3, 1, 0) : s.rivalry.score(3, 0, 1);
    const label = [name, score, draw ? s.rivalry.decider : s.rivalry.revenge, s.stickers.sameSetup].join(' · ');
    await page.evaluate(() => { Math.random = window.originalRandom; });
    await press(s.campaign.list);
    await page.waitForFunction(path => location.pathname === path, {}, albumPath);
    await see(s.stickers.album);
    // 앱을 다시 연 뒤에도 전적과 미리보기가 남아야 한다.
    await page.reload();
    await see(s.stickers.album);
    if (language === 'ko') {
      // 같은 상대라도 스티커를 누르면 새 셔플이다. 두기 전에 나가면 기존 배치가 남는다.
      await press(s.stickers.rematch);
      await random(0.9);
      await press([name, s.campaign.stage(id), s.rivalry.crowns].join(' · '), true);
      await opening(0.9);
      assert.equal(page.url(), base + '/campaign/' + id + '?entry=album');
      assert.deepEqual(await read(), saved);
      await page.goto(base + '/campaign');
    }
    if (language === 'ja') await press(s.stickers.rematch);
    await showRank(label);
    await shot(draw ? 'draw-album' : 'album');
    assert.deepEqual(await read(), saved);
    await random(0.9);
    await press(label, true);
    await see(s.battle.movesUsed(0));
    assert.equal(page.url(), base + '/campaign/' + id + '?entry=' + (draw ? 'tiebreak' : 'revenge'));
  };
  const metrics = async (games, revenge, victories) => {
    const sample = await page.evaluate(() => JSON.parse(localStorage.getItem('playtest:v1')));
    if (process.env.EXPO_PUBLIC_PLAYTEST === '1') assert.ok(sample, 'Missing playtest metrics');
    if (!sample) return;
    assert.equal(sample.skins.fox.games, games);
    assert.equal(sample.shuffleWins, victories);
    assert.equal(sample.revengeMoves, revenge);
    assert.equal(sample.comebackWins, draw ? 0 : victories);
    for (const key of ['nextMoves', 'shuffleMoves', 'retryMoves']) assert.equal(sample[key], 0, key);
  };
  try {
    await page.setViewport({ width: 320, height: 568, isMobile: true, hasTouch: true });
    if (language === 'ja') await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.evaluateOnNewDocument((language, id, wins, award) => {
      if (localStorage.getItem('progress:v1')) return;
      window.originalRandom = Math.random;
      Math.random = () => 0.01;
      localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
      localStorage.setItem('progress:v1', JSON.stringify({
        onboarded: true, guideDone: true, campaign: { 1: 3, 2: 3, 3: 3, 4: 2, 5: 2 },
        bestMoves: { 4: 10, 5: 13 }, shiny: { 1: true }, pieceSkin: 'fox', skinFirstWins: { fox: 1 },
        rivals: { [id]: { wins, losses: 0, draws: 0, last: 'win', streak: wins, ...award, shuffle: true } },
      }));
    }, language, id, wins, award);
    await page.goto(base + '/campaign/' + id + '?entry=album', { timeout: 60000 });
    await opening(0.01);
    const before = await read();
    await play(draw ? [[15, 10], [21, 15], [15, 21], [21, 15], [15, 21]] : [[18, 13], [13, 9], [15, 10], [22, 14]]);
    if (draw) await see(s.endings.repetition);
    let saved = await result(draw ? 'draw' : 'loss', 0.01);
    await metrics(1, 0, 0);
    // 재도전할 때 난수를 바꿔도 방금 둔 판을 재현해야 한다.
    await random(0.9);
    if (route === 'fresh') {
      await press(s.stickers.again);
      await opening(0.9);
      assert.deepEqual(await read(), saved);
      await play([[16, 11], [17, 12], [20, 17], [18, 12]]);
      saved = await result('fresh', 0.9);
      await random(0.01);
    }
    if (viaAlbum) await fromAlbum(saved);
    else await press(s.stickers.sameSetup, true);
    await opening(route === 'fresh' ? 0.9 : 0.01);
    await see(draw ? s.rivalry.tiebreak : s.rivalry.afterLoss[id - 1]);
    assert.deepEqual(await read(), saved);
    if (route === 'fresh') {
      await play([[15, 10]]);
      await see(s.battle.movesUsed(1));
      await press(s.game.restart);
      await opening(0.9);
      assert.deepEqual(await read(), saved);
      await metrics(3, 2, 0);
    } else {
      await metrics(1, 0, 0);
      await random(0.01);
      await shot(draw ? 'tiebreak' : route === 'album' ? 'restored' : 'again');
      const winningLine = draw ? [[15, 10], [10, 6], [17, 11], [22, 7]] : [[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]];
      await play(winningLine);
      await see(s.stickers.upgraded);
      if (!draw) await see(s.rivalry.comeback);
      await see(s.review.open);
      await shot(route + (recover ? '-crown-1' : '-won'));
      const won = await read();
      for (const key of ['campaign', 'bestMoves', 'pieceSkin', 'skinFirstWins']) assert.deepEqual(won[key], before[key], key);
      assert.deepEqual(won.rivals[id], {
        wins: wins + 1, losses: draw ? 0 : 1, draws: draw ? 1 : 0, last: 'win', streak: 1, ...award, shuffle: true,
        ...(recover && { crownOrder: 'NBQKR' }),
      });
      assert.deepEqual(won.shiny, { ...before.shiny, [id]: true });
      assert.deepEqual(won.highlights, draw ? [] : [
        { stageId: 5, shuffle: true, openingOrder: 'NBQKR', setupBest: 5, position: '.bk.rpqppBPnP.....PPN.QKR', from: 10, to: 6 },
      ]);
      if (recover) {
        let progress = won;
        for (const streak of [1, 2]) {
          await see(streak === 1 ? s.rivalry.crownRun(2) : s.rivalry.crownPoint);
          await see(s.stickers.again);
          if (resume) await resumeCrown(progress, streak);
          else {
            await random(0.9);
            await press(crownButton, true);
          }
          await opening(0.01);
          await see(streak + '/3');
          assert.deepEqual(await read(), progress);
          await random(0.01);
          await play(winningLine);
          await see(s.rivalry.streak(streak + 1));
          await shot(route + '-crown-' + (streak + 1));
          progress = await read();
          const { crownOrder, ...record } = won.rivals[id];
          assert.deepEqual(progress.rivals[id], { ...record, wins: wins + streak + 1, streak: streak + 1,
            ...(streak === 2 ? { crowned: true } : { crownOrder }) });
          for (const key of ['campaign', 'bestMoves', 'pieceSkin', 'skinFirstWins', 'shiny', 'highlights'])
            assert.deepEqual(progress[key], won[key], key);
        }
        await see(s.rivalry.crowned);
        assert.deepEqual(errors, []);
        if (resume) {
          await page.reload();
          await page.waitForFunction(path => location.pathname === path, {}, albumPath);
          await see(s.stickers.album);
          assert.deepEqual(await read(), progress);
        }
        console.log('PASS', language, route, resume ? 'reload' : 'direct', 'same setup → 1 → 2 → crown');
      }
      assert.ok(!await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
        .some(el => el.getAttribute('aria-label') === label), crownButton));
      if (recover) return;
      if (route === 'loss') await checkWinningMove({ page, s, see, press, tap, shot, read }, false);
      if (draw) assert.ok(!await page.evaluate(labels => [...document.querySelectorAll('[role="button"]')]
        .some(el => labels.includes(el.getAttribute('aria-label'))), [s.review.winningMove, s.review.finishPuzzle]));
      await metrics(2, draw ? 0 : 1, 1);
      if (viaAlbum) {
        // 승리한 뒤 예전 주소를 다시 열어도 지난 판이 살아나지 않는다.
        await page.reload();
        await page.waitForFunction(path => location.pathname === path, {}, albumPath);
        await see(s.stickers.album);
        assert.deepEqual(await read(), won);
      }
      if (route === 'album') {
        await press(s.review.myPuzzles + ' · 1', true);
        await see(s.review.savedWins(12));
        await shot('highlights');
        await press([s.review.myPuzzles, 1, s.league.opponents[4], s.campaign.stage(5), s.stickers.rematch].join(' · '), true);
        await see('0/2');
        await tap(12); await tap(6);
        await see('c3 → b4');
        await press(s.review.watchWin);
        await see('a3 → b4');
        await press(s.review.close);
        await see(s.review.savedWins(12));
        await see(s.daily.resume + ' · 1/2');
        await metrics(2, 1, 1);
        assert.deepEqual(await read(), { ...won, highlights: [{ ...won.highlights[0], found: ['c3b4'] }] });
        await press([s.review.myPuzzles, 1, s.league.opponents[4], s.campaign.stage(5), s.stickers.rematch].join(' · '), true);
        await see(s.daily.mateIn(1) + ' · 1/2');
        await tap(10); await tap(6);
        await see('2/2');
        await shot('puzzle-rematch');
        await random(0.9);
        await press(s.league.opponents[4] + ' · ' + s.review.sameMatch, true);
        await opening(0.01);
        await see(s.campaign.beatBest(5, 4));
        await metrics(2, 1, 1);
        const resumed = await read();
        assert.deepEqual(resumed.highlights, [{ ...won.highlights[0], found: ['c3b4', 'a3b4'] }]);
        assert.deepEqual({ ...resumed, highlights: won.highlights }, won);
        await random(0.01);
        await play([[15, 10], [17, 12], [16, 10], [21, 9], [10, 6]]);
        await see(s.review.open);
        const replayed = await read();
        assert.deepEqual(replayed.rivals[id], { ...won.rivals[id], wins: 5, streak: 2 });
        // 저장을 다시 읽으면 두 정답은 발견 순서에서 판 위의 순서로 정렬된다.
        assert.deepEqual(replayed.highlights, [{ ...won.highlights[0], found: ['a3b4', 'c3b4'] }]);
        assert.deepEqual(replayed.shiny, won.shiny);
        await see(s.campaign.tiedBest(5));
        await see(s.campaign.oneAway);
        await shot('tied');
        await press(s.campaign.oneCloser(4), true);
        await opening(0.01);
        await see(s.campaign.beatBest(5, 4));
      }
    }
    assert.deepEqual(errors, []);
    console.log('PASS', language, route, 'shuffle retry');
  } catch (error) {
    await shot(route + '-fail');
    console.error(route, language, await page.evaluate(() => document.body.innerText.slice(-500)), errors);
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const args = process.argv.slice(3);
  const modes = args.filter(arg => arg.startsWith('--'));
  const selected = args.filter(arg => !arg.startsWith('--'));
  const languages = selected.length ? selected : Object.keys(dictionaries);
  for (const language of languages) {
    if (modes.includes('--resume')) await Promise.all(['loss', 'draw'].map(route => check(language, route, true, true)));
    if (modes.includes('--crown')) await Promise.all(['loss', 'draw'].map(route => check(language, route, true)));
    if (!modes.length || modes.includes('--puzzle')) await check(language, 'loss');
    if (!modes.length || modes.includes('--album')) await check(language, 'album');
    if (!modes.length || modes.includes('--tiebreak')) await check(language, 'tiebreak');
  }
  if (!modes.length && languages.includes('ko')) {
    await check('ko', 'draw');
    await check('ko', 'fresh');
  }
} finally {
  const child = browser.process();
  await browser.close();
  child?.stdout?.destroy();
  child?.stderr?.destroy();
}
