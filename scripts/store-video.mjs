// 스토어 미리보기 영상: 실제 앱을 자동으로 조작하며 1080x1920 · 30fps H.264 MP4로 녹화 (Play 홍보 영상·YouTube Shorts용)
// 사용: 개발 서버(npm run web)를 켠 상태에서  node scripts/store-video.mjs [주소=http://localhost:8081] [언어=en]
//       → assets/store/video/preview-<언어>.mp4 (용량이 커서 git에는 올리지 않음)
// 원리: 페이지의 시계(setTimeout·setInterval·requestAnimationFrame·Date·performance.now)를 가짜로 바꿔 1/30초씩 직접 흘리고
//       매 순간을 스크린샷으로 찍음 → 캡처가 느려도 영상은 매끄러움. 인코딩은 Chrome WebCodecs + mp4-muxer (ffmpeg 불필요)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { findBrowser } from './lib/browser.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.argv[2] ?? 'http://localhost:8081';
const LOCALE = process.argv[3] ?? 'en';
const FPS = 30;
const VIEWPORT = { width: 360, height: 640, deviceScaleFactor: 3 }; // 1080x1920 (9:16)
const BITRATE = 6_000_000;
// 패키지 exports에 없는 UMD 파일(전역 Mp4Muxer)을 브라우저에 그대로 넣음
const MUXER = join(ROOT, 'node_modules', 'mp4-muxer', 'build', 'mp4-muxer.js');

// 화면 버튼 글자 (src/i18n과 같아야 함)
const TEXT = {
  ko: { tapCapsule: '캡슐을 톡 눌러 봐요', firstBattle: '첫 배틀 시작! ▶', start: '배틀 시작!' },
  en: { tapCapsule: 'Tap the capsule', firstBattle: 'Start first battle ▶', start: 'Battle start!' },
  ja: { tapCapsule: 'カプセルをタップ', firstBattle: 'はじめてのバトル ▶', start: 'バトル開始!' },
  es: { tapCapsule: 'Toca la cápsula', firstBattle: 'Primera batalla ▶', start: '¡A la batalla!' },
  pt: { tapCapsule: 'Toque na cápsula', firstBattle: 'Primeira batalha ▶', start: 'Começar batalha!' },
  de: { tapCapsule: 'Tippe auf die Kapsel', firstBattle: 'Erster Kampf ▶', start: 'Kampf starten!' },
  fr: { tapCapsule: 'Touche la capsule', firstBattle: 'Premier combat ▶', start: 'Au combat !' },
};

// 페이지에 심는 가짜 시계. 처음엔 진짜 시계 그대로 두고, __clock.start() 뒤부터 advance(ms)로만 시간이 흐름
const installClock = () => {
  const real = {
    setTimeout: window.setTimeout.bind(window),
    setInterval: window.setInterval.bind(window),
    clearTimeout: window.clearTimeout.bind(window),
    raf: window.requestAnimationFrame.bind(window),
    caf: window.cancelAnimationFrame.bind(window),
    now: Date.now.bind(Date),
    perf: performance.now.bind(performance),
  };
  const RealDate = Date;
  const FIRST_ID = 1e9; // 가짜 타이머 번호 (진짜 타이머 번호와 겹치지 않게)
  let virtual = false;
  let now = 0;
  let dateOffset = 0;
  let nextId = FIRST_ID;
  const timers = new Map();
  let frames = new Map();

  window.__clock = {
    start() {
      if (virtual) return;
      now = real.perf();
      dateOffset = real.now() - now;
      virtual = true;
    },
    // 시간을 ms만큼 흘리며 그 사이 타이머를 순서대로 실행하고, 마지막에 애니메이션 프레임 한 번
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let dueId = null;
        let due = null;
        for (const [id, timer] of timers) if (timer.at <= target && (!due || timer.at < due.at)) [dueId, due] = [id, timer];
        if (!due) break;
        now = Math.max(now, due.at);
        if (due.every) due.at += due.every;
        else timers.delete(dueId);
        try {
          due.fn(...due.args);
        } catch (error) {
          console.error(error);
        }
      }
      now = target;
      const callbacks = frames;
      frames = new Map();
      for (const callback of callbacks.values()) {
        try {
          callback(now);
        } catch (error) {
          console.error(error);
        }
      }
    },
  };

  window.setTimeout = (fn, ms = 0, ...args) => {
    if (!virtual) return real.setTimeout(fn, ms, ...args);
    const id = nextId++;
    timers.set(id, { at: now + Math.max(0, Number(ms) || 0), fn, args, every: 0 });
    return id;
  };
  window.setInterval = (fn, ms = 0, ...args) => {
    if (!virtual) return real.setInterval(fn, ms, ...args);
    const every = Math.max(1, Number(ms) || 0);
    const id = nextId++;
    timers.set(id, { at: now + every, fn, args, every });
    return id;
  };
  window.clearTimeout = window.clearInterval = id => (id >= FIRST_ID ? timers.delete(id) : real.clearTimeout(id));
  window.requestAnimationFrame = callback => {
    if (!virtual) return real.raf(callback);
    const id = nextId++;
    frames.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = id => (id >= FIRST_ID ? frames.delete(id) : real.caf(id));
  Object.defineProperty(performance, 'now', { configurable: true, value: () => (virtual ? now : real.perf()) });
  window.Date = class extends RealDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(virtual ? now + dateOffset : real.now());
    }
    static now() {
      return virtual ? now + dateOffset : real.now();
    }
  };
};

// 인코더 페이지 안에서 실행: JPEG 프레임을 받아 H.264로 압축하고 MP4로 묶음
const setupEncoder = (width, height, fps, bitrate) => {
  const { Muxer, ArrayBufferTarget } = window.Mp4Muxer;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: 'avc', width, height, frameRate: fps }, fastStart: 'in-memory' });
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: error => (window.__encodeError = String(error)),
  });
  encoder.configure({ codec: 'avc1.640028', width, height, bitrate, framerate: fps });
  let index = 0;
  let result = null;
  window.__encoder = {
    async add(base64) {
      const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
      const frame = new VideoFrame(bitmap, { timestamp: Math.round((index * 1e6) / fps), duration: Math.round(1e6 / fps) });
      encoder.encode(frame, { keyFrame: index % (fps * 2) === 0 });
      frame.close();
      bitmap.close();
      index++;
      if (encoder.encodeQueueSize > 6) await encoder.flush();
    },
    async finish() {
      await encoder.flush();
      muxer.finalize();
      result = new Uint8Array(muxer.target.buffer);
      return result.length;
    },
    // 결과를 4MB씩 base64로 꺼냄
    chunk(start) {
      const part = result.subarray(start, start + 4 * 1024 * 1024);
      let text = '';
      for (let i = 0; i < part.length; i += 0x8000) text += String.fromCharCode(...part.subarray(i, i + 0x8000));
      return btoa(text);
    },
  };
};

const main = async () => {
  const t = TEXT[LOCALE];
  if (!t) throw new Error(`지원하지 않는 언어: ${LOCALE}`);
  const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true, args: ['--hide-scrollbars', '--mute-audio'] });
  const frames = [];
  try {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    await page.setViewport(VIEWPORT);
    await page.evaluateOnNewDocument(
      lang => {
        Object.defineProperty(navigator, 'language', { get: () => lang });
        Object.defineProperty(navigator, 'languages', { get: () => [lang] });
      },
      LOCALE
    );
    await page.evaluateOnNewDocument(installClock);

    // 한 프레임: 시간을 1/30초 흘리고 찍기
    const frame = async () => {
      await page.evaluate(ms => window.__clock.advance(ms), 1000 / FPS);
      frames.push(await page.screenshot({ type: 'jpeg', quality: 92, optimizeForSpeed: true, encoding: 'base64' }));
    };
    const hold = async seconds => {
      for (let i = 0; i < Math.round(seconds * FPS); i++) await frame();
    };
    // 장면 시작: 화면을 열고 다 그려질 때까지 진짜 시간으로 기다린 뒤 가짜 시계로 전환 (이동하는 동안은 녹화하지 않음 = 컷)
    const open = async path => {
      await page.goto(BASE + path, { waitUntil: 'networkidle0', timeout: 120_000 });
      await new Promise(resolve => setTimeout(resolve, 1500));
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => window.__clock.start());
    };
    const tapLabel = async label => {
      const point = await page.evaluate(text => {
        const rect = [...document.querySelectorAll('[aria-label]')].find(el => el.getAttribute('aria-label') === text)?.getBoundingClientRect();
        return rect && { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      }, label);
      if (!point) throw new Error(`"${label}"을 찾지 못함`);
      await page.mouse.click(point.x, point.y);
    };
    const tapText = label =>
      page.evaluate(text => {
        const el = [...document.querySelectorAll('[role="button"]')].reverse().find(d => d.innerText?.trim() === text);
        if (!el) throw new Error(`"${text}" 버튼을 찾지 못함`);
        el.click();
      }, label);
    const boardPoint = (r, c) =>
      page.evaluate(
        (row, col) => {
          const board = [...document.querySelectorAll('div')].find(
            d => getComputedStyle(d).borderTopWidth === '4px' && d.querySelectorAll('div[tabindex="0"]').length === 25
          );
          const rect = board.querySelectorAll('div[tabindex="0"]')[row * 5 + col].getBoundingClientRect();
          return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        },
        r,
        c
      );
    const tapSquare = async (r, c) => {
      const point = await boardPoint(r, c);
      await page.mouse.click(point.x, point.y);
    };
    // 첫 배틀 가이드의 손가락(👆)이 가리키는 칸
    const pointerSquare = () =>
      page.evaluate(() => {
        const board = [...document.querySelectorAll('div')].find(
          d => getComputedStyle(d).borderTopWidth === '4px' && d.querySelectorAll('div[tabindex="0"]').length === 25
        );
        const finger = [...board.querySelectorAll('div')].find(d => d.innerText?.trim() === '👆' && !d.querySelector('div'));
        if (!finger) return null;
        const cells = board.querySelectorAll('div[tabindex="0"]');
        const first = cells[0].getBoundingClientRect();
        const size = first.width;
        const rect = finger.getBoundingClientRect();
        return { r: Math.floor((rect.y + rect.height / 2 - first.y) / size), c: Math.floor((rect.x + rect.width / 3 - first.x) / size) };
      });
    const tapPointer = async () => {
      const square = await pointerSquare();
      if (!square) throw new Error('가이드 손가락을 찾지 못함');
      await tapSquare(square.r, square.c);
    };

    // 1) 첫 실행: 캡슐 톡톡톡 → 블루 팀 등장
    await open('/');
    await hold(1.2);
    for (let i = 0; i < 3; i++) {
      await tapLabel(t.tapCapsule);
      await hold(i < 2 ? 0.45 : 2.6);
    }
    // 2) 첫 배틀: VS 화면 → 손가락 가이드대로 폰 전진 → 잡기 (반짝이 + 전력 -N)
    await tapText(t.firstBattle);
    await hold(2.2);
    await tapText(t.start);
    await hold(0.8);
    await tapPointer();
    await hold(0.4);
    await tapPointer();
    await hold(2.6);
    await tapPointer();
    await hold(0.4);
    await tapPointer();
    await hold(1.8);
    console.log(`✓ 첫 실행·첫 배틀 (${frames.length}프레임)`);

    // 3) 폰 레슨: 끝 줄에 닿아 퀸으로 진화
    await open('/learn/pawn');
    await hold(0.6);
    for (const [fr, fc, tr, tc] of [[3, 1, 2, 1], [2, 1, 1, 2], [1, 2, 0, 2]]) {
      await tapSquare(fr, fc);
      await hold(0.25);
      await tapSquare(tr, tc);
      await hold(0.65);
    }
    await hold(2.2);
    console.log(`✓ 진화 (${frames.length}프레임)`);

    // 4) 퍼즐 도장 1번: 퀸으로 체크메이트 → 도장 쾅 → 결과 창
    await open('/practice/1');
    await hold(0.6);
    await tapSquare(4, 3);
    await hold(0.3);
    await tapSquare(2, 3);
    await hold(3.0);
    console.log(`✓ 체크메이트 (${frames.length}프레임, ${(frames.length / FPS).toFixed(1)}초)`);
    await context.close();

    // 인코딩 (WebCodecs는 보안 컨텍스트가 필요해서 localhost 주소에서 실행)
    const encoderPage = await browser.newPage();
    await encoderPage.goto(BASE + '/favicon.ico');
    await encoderPage.addScriptTag({ path: MUXER });
    const width = VIEWPORT.width * VIEWPORT.deviceScaleFactor;
    const height = VIEWPORT.height * VIEWPORT.deviceScaleFactor;
    await encoderPage.evaluate(setupEncoder, width, height, FPS, BITRATE);
    for (const data of frames) await encoderPage.evaluate(d => window.__encoder.add(d), data);
    const size = await encoderPage.evaluate(() => window.__encoder.finish());
    const error = await encoderPage.evaluate(() => window.__encodeError);
    if (error) throw new Error(error);
    const parts = [];
    for (let start = 0; start < size; start += 4 * 1024 * 1024) {
      parts.push(Buffer.from(await encoderPage.evaluate(s => window.__encoder.chunk(s), start), 'base64'));
    }
    const outDir = join(ROOT, 'assets', 'store', 'video');
    mkdirSync(outDir, { recursive: true });
    const out = join(outDir, `preview-${LOCALE}.mp4`);
    writeFileSync(out, Buffer.concat(parts));
    console.log(`✓ ${out} (${(size / 1024 / 1024).toFixed(1)}MB, ${width}x${height}, ${(frames.length / FPS).toFixed(1)}초)`);
  } finally {
    await browser.close();
  }
};

main().catch(error => {
  console.error(error);
  process.exit(1);
});
