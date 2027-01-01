import assert from 'node:assert/strict';

// 두 설욕전 모두 달빛 여우 폰이 상대 퀸을 잡는다. 마지막 줄에 닿은 판만 승급한다.
export async function checkWinningMove({ page, s, see, press, tap, shot, read }, promotion) {
  const saved = await read();
  const [from, to] = promotion ? [7, 3] : [10, 6];
  const board = end => page.waitForFunction((from, to, mover, target) =>
    [...document.querySelectorAll('div')].some(el => {
      if (getComputedStyle(el).borderTopWidth !== '4px') return false;
      const cells = el.querySelectorAll('div[tabindex="0"]');
      if (cells.length !== 25) return false;
      const matches = (i, piece) => {
        const cell = cells[i], r = cell.getBoundingClientRect();
        if (!cell.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
        const img = cell.querySelector('img');
        if (!piece) return !img;
        if (!img?.naturalWidth) return false;
        const path = decodeURIComponent(img.src).replace(/\.[a-f0-9]{32}\.png\b/, '.png');
        return path.includes('/pieces/fox/' + piece + '.png');
      };
      return matches(from, mover) && matches(to, target);
    }), { timeout: 12000 }, from, to, end ? null : 'wP', end ? (promotion ? 'wQ' : 'wP') : 'bQ');

  const original = promotion ? 'c4 → d5' : 'a3 → b4';
  const openPuzzle = async () => {
    await press(s.review.finishPuzzle, true);
    await see(s.daily.mateIn(1));
    await board(false);
    assert.ok(!await page.evaluate(text => document.body.innerText.includes(text), original));
  };
  await openPuzzle();
  await shot('puzzle');
  await tap(18); await tap(13);
  await see(s.review.drillMiss);
  await press(s.daily.hint);
  await see(s.daily.hintShown);
  await tap(from); await tap(to);
  await see(s.daily.solved);
  await see(original);
  await board(true);
  await shot('puzzle-solved');
  if (promotion) {
    await press(s.practice.retry);
    await board(false);
    await see(s.game.sideTurn(s.side.w));
  } else {
    await see('1/2');
    await press(s.review.close);
    await see(s.rivalry.comeback);
    await openPuzzle();
    await see(s.daily.mateIn(1) + ' · 1/2');
    await board(false);
    await tap(from); await tap(to);
    await see(s.review.alreadyFound);
    await press(s.daily.hint);
    await see(s.daily.hintShown);
    await page.waitForFunction(() => [...document.querySelectorAll('div')].some(el => {
      const cells = el.querySelectorAll('div[tabindex="0"]');
      if (cells.length !== 25 || getComputedStyle(cells[12]).borderTopWidth !== '4px') return false;
      const r = cells[12].getBoundingClientRect();
      return cells[12].contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), { timeout: 5000 });
    await shot('another');
    await tap(12); await tap(to);
    await see('c3 → b4');
    await see('2/2');
    await shot('all');
  }
  await press(s.review.watchWin);
  await see(original);
  await board(true);
  await press(s.review.close);
  await see(s.rivalry.comeback);
  const solved = await read();
  assert.deepEqual({ ...solved, highlights: saved.highlights }, saved, 'Only personal puzzle answers may change');
  assert.deepEqual(solved.highlights, [{ ...saved.highlights[0], found: promotion ? ['c4d5'] : ['a3b4', 'c3b4'] }]);
  await openPuzzle();
  if (!promotion) await see('0/2');
  await press(s.review.close);
  await press(s.review.winningMove, true);
  await see(original);
  await board(true);
  await shot('finish');
  await press(s.tactics.before);
  await board(false);
  await shot('before');
  await press(s.tactics.after);
  await board(true);
  await press(s.review.close);
  await see(s.rivalry.comeback);
  await see(s.review.open);
  await press(s.review.open);
  await see(s.review.title);
  // 분석이 끝나면 창 크기가 달라져 위쪽 닫기 버튼도 이동한다.
  await page.waitForFunction(labels => labels.some(text => document.body.innerText.includes(text)),
    { timeout: 12000 }, [s.review.legendPlayed, s.review.clean]);
  await press(s.review.close, true);
  await see(s.rivalry.comeback);
  assert.deepEqual(await read(), solved, 'Watching a win must not change progress');
  await openPuzzle();
  await tap(from); await tap(to);
  await see(original);
  await press(s.league.opponents[4] + ' · ' + (solved.highlights[0].shuffle ? s.review.sameMatch : s.stickers.next), true);
  await see(s.battle.movesUsed(0));
  await see(solved.highlights[0].shuffle ? s.campaign.beatBest(5, 4) : s.campaign.retryBest(4));
  assert.deepEqual(await read(), solved, 'Starting a rematch must not record another win');
}
