import assert from 'node:assert/strict';
import { puzzlePage } from './puzzle-page.mjs';

export function drillComparison(page, review) {
  const { see, press } = puzzlePage(page);
  const noComparison = async () => assert.ok(!await page.evaluate(labels =>
    [...document.querySelectorAll('[role="button"]')].some(el => labels.includes(el.getAttribute('aria-label'))),
  [review.legendPlayed, review.legendBest]));

  // 패배한 판이 모달 뒤에도 남으므로 화면 앞쪽의 판만 비교한다.
  const readBoard = () => page.evaluate(() => {
    for (const el of document.querySelectorAll('div')) {
      if (getComputedStyle(el).borderTopWidth !== '4px') continue;
      const cells = [...el.querySelectorAll('div[tabindex="0"]')];
      const r = el.getBoundingClientRect();
      if (cells.length !== 25 || !el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) continue;
      return { bounds: [r.x, r.y, r.width, r.height], pieces: cells.map(cell => cell.querySelector('img')?.src) };
    }
    throw Error('Missing practice board');
  });
  const compare = async (reason, path, shot) => {
    await see(reason);
    await see(review.drillSaved);
    await shot('solved');
    const solved = await readBoard();
    await press(review.legendPlayed, true);
    await see(review.playedMated);
    await see(path);
    await shot('played');
    const played = await readBoard();
    assert.deepEqual(played.bounds, solved.bounds, 'Board shifted during comparison');
    assert.notDeepEqual(played.pieces, solved.pieces);
    await press(review.legendBest, true);
    await see(reason);
    await see(review.drillSaved);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    assert.deepEqual(await readBoard(), solved);
  };
  return { noComparison, compare };
}
