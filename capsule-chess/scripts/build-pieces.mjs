// 기물 몬스터(design/creatures.mjs)를 앱에서 쓰는 투명 배경 PNG로 렌더링
// 사용: node scripts/build-pieces.mjs  → assets/pieces/{w,b}{K,Q,R,B,N,P}.png (240x240)
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { PIECE_TYPES, crownSvg, piece } from '../design/creatures.mjs';
import { COSTUMES } from '../design/skins.mjs';
import { FAMILIES, collectorPiece } from '../design/collection.mjs';
import { stageSvg, sparkSvg } from '../design/stages.mjs';
import { findBrowser } from './lib/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'pieces');
const SIZE = 240;

// --skins 옵션은 기본 기물을 다시 만들지 않고 의상만 렌더링한다.
const crownOnly = process.argv.includes('--crown');
const sets = crownOnly ? {} : process.argv.includes('--skins') ? { ...COSTUMES, ...FAMILIES }
  : process.argv.includes('--collection') ? FAMILIES : { '': () => ({}) };
const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true });
try {
  const page = await browser.newPage();
  async function render(file, svg) {
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    const element = await page.$('svg');
    await element.screenshot({ path: join(OUT, file), omitBackground: true });
    await element.dispose();
    console.log(`✓ assets/pieces/${file}`);
  }
  await page.setViewport({ width: 1080, height: 648, deviceScaleFactor: 1 });
  if (crownOnly || '' in sets) {
    mkdirSync(OUT, { recursive: true });
    await render('crown.png', crownSvg);
  }
  for (const [id, costume] of Object.entries(sets)) {
    mkdirSync(join(OUT, id), { recursive: true });
    if (id in FAMILIES) {
      await render(join(id, 'stage.png'), stageSvg(id));
      await render(join(id, 'spark.png'), sparkSvg(id));
    }
    for (const team of ['w', 'b']) {
      for (const type of PIECE_TYPES) {
        const svg = id in FAMILIES ? collectorPiece(id, team, type, 360) : piece(team, type, SIZE, costume(team, type));
        await render(join(id, `${team}${type}.png`), svg);
      }
    }
  }
} finally {
  await browser.close();
}
