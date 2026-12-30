// node --import ./scripts/register-ts.mjs scripts/smoke-collection.mjs http://localhost:8082
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';
import { COLLECTION } from '../src/campaign/skins.ts';
import { dictionaries } from '../src/i18n/index.ts';
import { findBrowser } from './lib/browser.mjs';
import { puzzlePage } from './lib/puzzle-page.mjs';

const base = (process.argv[2] ?? 'http://localhost:8081').replace(/\/$/, '');
const out = 'release/candidate/screenshots';
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function check(id, language, width, height) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const s = dictionaries[language];
  const t = s.skins;
  const reduced = language === 'ja';
  await page.setViewport({ width, height });
  if (reduced) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.evaluateOnNewDocument(language => {
    if (localStorage.getItem('progress:v1')) return;
    localStorage.setItem('settings:v1', JSON.stringify({ language, soundEnabled: false }));
    localStorage.setItem('progress:v1', JSON.stringify({
      onboarded: true, guideDone: true, pieceSkin: 'stellar', campaign: { 1: 3, 2: 2, 3: 1, 4: 1 },
    }));
  }, language);
  const { click, press, tap, see } = puzzlePage(page);
  const read = (key = 'progress:v1') => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const shot = name => page.screenshot({ path: `${out}/${name}-${id}-${language}.png` });
  const present = file => page.waitForFunction(path =>
    [...document.images].some(i => i.complete && i.naturalWidth && decodeURIComponent(i.src).includes(path)),
  { timeout: 12000 }, '/pieces/' + id + '/' + file);
  const equippedMatch = async () => {
    await see(s.campaign.hint);
    await see(s.league.opponents[4]);
    const url = new URL(page.url());
    assert.equal(url.pathname, '/campaign/5');
    assert.equal(url.searchParams.get('entry'), 'skins');
    assert.ok(!await page.evaluate(label => [...document.querySelectorAll('[role="button"]')]
      .some(el => el.innerText.trim() === label), s.league.start));
    // 미리보기·팀 패널·뒤에 남은 화면은 제외하고 실제 대국판의 기물만 검사한다.
    await page.waitForFunction(id => [...document.querySelectorAll('div')].some(board => {
      if (getComputedStyle(board).borderTopWidth !== '4px' || board.querySelectorAll('div[tabindex="0"]').length !== 25) return false;
      const pieces = [...board.querySelectorAll('img')];
      if (pieces.length !== 20 || pieces.some(i => !i.complete || !i.naturalWidth)) return false;
      const codes = pieces.map(i => decodeURIComponent(i.src).split('/pieces/' + id + '/')[1]?.split('.')[0]);
      return codes.every(code => /^[wb][KQRBNP]$/.test(code)) && new Set(codes).size === 12;
    }), { timeout: 12000 }, id);
  };
  const fits = async text => {
    const rect = await page.evaluate(label => {
      const el = [...document.querySelectorAll('[role="button"]')].find(e =>
        e.getAttribute('aria-label') === label || e.innerText.trim() === label);
      const r = el?.getBoundingClientRect();
      if (!r) return null;
      // 뷰포트 안에 있어도 고정된 착용 버튼이 두 번째 줄의 이름을 덮을 수 있다.
      const visible = el.contains(document.elementFromPoint(r.left + r.width / 2, r.bottom - 6));
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, visible, pageWidth: document.documentElement.scrollWidth };
    }, text);
    const { width, height } = page.viewport();
    assert.ok(rect?.visible && rect.left >= 0 && rect.right <= width && rect.top >= 0 && rect.bottom <= height && rect.pageWidth <= width,
      JSON.stringify({ text, rect, width, height }));
  };
  try {
    await page.goto(base + '/skins?preview=' + id);
    await see(t.use);
    await present('stage.png');
    await wait(500);
    await fits(t.use);
    await fits(t.trial + ' ›');
    for (const name of Object.values(t.names)) await fits(name);
    await shot('shop');
    const before = await read();
    await click(t.trial + ' ›');
    await see(t.prompt);
    await present('wP.png');
    await wait(500);
    await shot('trial');
    await tap(7);
    await tap(3);
    await see(t.again);
    await wait(320);
    await shot('burst');
    await see(s.evolution.continue);
    await present('wQ.png');
    await present('stage.png');
    await wait(1750);
    await shot('evolution');
    await click(s.evolution.continue);
    await wait(500);
    await click(t.back);
    await see(t.use);
    await wait(450);
    assert.deepEqual(await read(), before);
    await press(t.use);
    await see(s.themes.inUse);
    await see(s.league.opponents[4]);
    await see(t.play);
    await fits(t.play);
    await fits(s.stickers.back);
    for (const name of Object.values(t.names)) await fits(name);
    const equipped = await read();
    assert.equal(equipped.pieceSkin, id);
    assert.deepEqual(equipped.campaign, before.campaign);
    await shot('equipped');
    // 프랑스어는 세트 이름이 두 줄이 되기 쉬워 고정 버튼과 겹치지 않는지 중간 높이에서도 확인한다.
    if (language === 'fr') {
      for (const [w, h] of [[360, 640], [390, 700], [414, 770], [width, height]]) {
        await page.setViewport({ width: w, height: h });
        await wait(300);
        for (const label of [...Object.values(t.names), s.stickers.back, t.play]) await fits(label);
      }
    }
    await press(t.play);
    await equippedMatch();
    await wait(700);
    await shot('match');
    await tap(15); await tap(10);
    await see(s.battle.movesUsed(1));
    await wait(950);
    const sample = await read('playtest:v1');
    if (base.endsWith(':8082')) {
      assert.deepEqual(sample.skins[id], { previews: 1, trials: 1, equips: 1, games: 1 });
      assert.equal(sample.nextMoves, 0);
    }
    if (base.endsWith(':8081')) assert.equal(sample, null);
    await page.reload();
    await equippedMatch();
    assert.deepEqual(await read(), equipped);
    assert.deepEqual(errors, []);
    console.log('PASS', id, language, width, 'preview → capture → evolution → equip → play stage 5 → first move → reload');
  } catch (error) {
    await shot('failed');
    console.error(page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(-400));
    throw error;
  } finally {
    await context.close();
  }
}

try {
  const languages = process.argv.length > 3 ? process.argv.slice(3) : Object.keys(dictionaries);
  for (const lang of languages) {
    const sets = lang === 'ko' ? COLLECTION : [COLLECTION[Object.keys(dictionaries).indexOf(lang) % COLLECTION.length]];
    for (const id of sets) await check(id, lang, ...(lang === 'ko' ? [390, 844] : [320, 568]));
  }
} finally {
  await browser.close();
}
