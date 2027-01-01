export function puzzlePage(page, { touch = false } = {}) {
  const activate = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
  const see = label => page.waitForFunction(text => document.body.innerText.includes(text), { timeout: 12000 }, label);
  const click = label => page.evaluate(text => {
    const button = [...document.querySelectorAll('[role="button"]')].find(el => el.innerText.trim() === text);
    if (!button) throw Error('Missing ' + text);
    button.click();
  }, label);
  // 여러 화면에 같은 버튼이 남아 있으면 사용자가 지금 누를 수 있는 버튼을 찾는다.
  const press = async (label, ariaOnly = false) => {
    const point = await page.waitForFunction((label, ariaOnly) => {
      for (const button of document.querySelectorAll('[role="button"]')) {
        if (button.getAttribute('aria-disabled') === 'true') continue;
        if (button.getAttribute('aria-label') !== label && (ariaOnly || button.innerText.trim() !== label)) continue;
        const r = button.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth &&
            button.contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return false;
    }, { timeout: 12000 }, label, ariaOnly);
    const { x, y } = await point.jsonValue();
    await point.dispose();
    await activate(x, y);
  };
  const tap = async index => {
    const point = await page.waitForFunction(i => {
      // 이전 화면의 판이 남아 있는 전환 중에는 실제로 터치할 수 있는 칸만 선택한다.
      for (const board of document.querySelectorAll('div')) {
        if (getComputedStyle(board).borderTopWidth !== '4px') continue;
        const cells = board.querySelectorAll('div[tabindex="0"]');
        if (cells.length !== 25) continue;
        const rect = board.getBoundingClientRect();
        if (rect.width <= 0 || rect.left < 0 || rect.right > innerWidth) continue;
        const box = cells[i].getBoundingClientRect();
        const x = box.x + box.width / 2, y = box.y + box.height / 2;
        if (cells[i].contains(document.elementFromPoint(x, y))) return { x, y };
      }
      return false;
    }, { timeout: 12000 }, index);
    const { x, y } = await point.jsonValue();
    await point.dispose();
    await activate(x, y);
  };
  // 라우터도 Math.random으로 방문 기록을 구분한다. 테스트 수순을 두는 동안만 난수를 고정한다.
  const withFixedMoves = async play => {
    const original = await page.evaluateHandle(() => Math.random);
    try {
      await page.evaluate(() => { Math.random = () => 0.01; });
      return await play();
    } finally {
      await page.evaluate(random => { Math.random = random; }, original);
      await original.dispose();
    }
  };
  const skinOpening = async (pieces, skin) => {
    await page.waitForFunction((pieces, skin) => [...document.querySelectorAll('div')].some(board => {
      if (getComputedStyle(board).borderTopWidth !== '4px') return false;
      const cells = board.querySelectorAll('div[tabindex="0"]');
      return cells.length === pieces.length && pieces.every((piece, index) => {
        const cell = cells[index];
        const r = cell.getBoundingClientRect();
        if (!cell.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))) return false;
        const img = cell.querySelector('img');
        if (!piece) return !img;
        if (!img?.naturalWidth) return false;
        // Pages 번들에서는 파일명에 Expo의 콘텐츠 해시가 붙는다.
        const path = decodeURIComponent(img.src).replace(/\.[a-f0-9]{32}\.png\b/, '.png');
        return path.includes('/pieces/' + (skin === 'classic' ? '' : skin + '/') + piece + '.png');
      });
    }), { timeout: 12000 }, pieces, skin);
  };
  return { see, click, tap, press, withFixedMoves, skinOpening, foxOpening: pieces => skinOpening(pieces, 'fox') };
}
