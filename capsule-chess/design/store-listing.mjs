// 스토어 등록용 휴대폰 스크린샷: 큰 제목 + 휴대폰 틀 안의 실제 앱 화면 + 몬스터 장식
// 먼저 node scripts/store-screenshots.mjs 로 원본 화면을 찍은 뒤 실행:  node design/store-listing.mjs [언어 하나만] [play|iphone]
// → play: assets/store/listing/<언어>/01~06.png (1080×1920), iphone: assets/store/app-store/iphone/<언어>/01~06.png (1320×2868)
// (첫 장이 검색 결과에서 가장 많이 보이므로 "5×5 미니 체스" 배틀 화면부터)
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOLD, INK, TEAMS, piece } from './creatures.mjs';
import { FONT_LINK, closeRenderer, renderHtml } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES = process.argv[2] ? [process.argv[2]] : ['ko', 'en', 'ja', 'es', 'pt', 'de', 'fr'];
const FONT = { ko: 'Jua', ja: 'Mochiy Pop One' };

// 스토어별 크기. k는 글자·장식 배율, phone은 휴대폰 틀(테두리 포함), band는 뒤쪽 비스듬한 색 띠
const LAYOUTS = {
  play: {
    size: { width: 1080, height: 1920 }, k: 1, raw: ['screenshots'], out: ['listing'],
    head: { top: 64, height: 330 }, phone: { left: 190, top: 440, width: 700, height: 1400 }, band: { left: -300, top: -620, width: 1700, height: 1080 },
  },
  iphone: {
    size: { width: 1320, height: 2868 }, k: 1.22, raw: ['app-store', 'raw', 'iphone'], out: ['app-store', 'iphone'],
    head: { top: 120, height: 440 }, phone: { left: 170, top: 640, width: 980, height: 2090 }, band: { left: -370, top: -760, width: 2080, height: 1420 },
  },
};
const LAYOUT = LAYOUTS[process.argv[3] ?? 'play'];
if (!LAYOUT) throw new Error(`크기는 ${Object.keys(LAYOUTS).join(' · ')} 중 하나`);
const { size, k, head, phone, band } = LAYOUT;
const u = n => Math.round(n * k * 10) / 10;

// 순서대로: 원본 화면, 장식 몬스터 (왼쪽 아래 · 오른쪽 위)
const SHOTS = [
  { file: '02-battle', deco: [['w', 'N'], ['b', 'R']] },
  { file: '07-opening', deco: [['w', 'Q'], ['w', 'P']] },
  { file: '03-versus', deco: [['w', 'P'], ['b', 'K']] },
  { file: '05-evolution', deco: [['w', 'P'], ['w', 'Q']] },
  { file: '04-daily', deco: [['w', 'B'], ['b', 'N']] },
  { file: '01-home', deco: [['w', 'K'], ['b', 'B']] },
];

// [제목, 한 줄 설명] — 제목은 짧고 크게, 장마다 하나의 매력만
const CAPTIONS = {
  ko: [
    ['5×5 미니 체스', '귀여운 몬스터와 짧게 한 판'],
    ['첫 캡슐을 열어 봐요', '나만의 몬스터 팀이 기다려요'],
    ['라이벌 20명과 배틀', '캡슐 리그에서 배지를 모아요'],
    ['폰이 퀸으로 진화!', '끝 줄에 닿으면 반짝반짝'],
    ['매일 새로운 퍼즐', '🔥 연속 기록을 이어 가요'],
    ['체스를 쉽게 배워요', '레슨·퍼즐·자유 대전, 오프라인으로'],
  ],
  en: [
    ['Quick 5×5 chess', 'Cute monsters on a tiny board'],
    ['Open your first capsule', 'Your monster team is waiting'],
    ['Battle 20 rivals', 'Collect badges in the Capsule League'],
    ['Pawns evolve into queens!', 'Reach the last row and sparkle'],
    ['A new puzzle every day', 'Keep your 🔥 streak alive'],
    ['Learn chess the easy way', 'Lessons, puzzles and free play, offline'],
  ],
  ja: [
    ['5×5のミニチェス', 'かわいいモンスターとサクッと1局'],
    ['カプセルを開けよう!', 'きみのモンスターチームが待ってる'],
    ['ライバル20人とバトル', 'カプセルリーグでバッジを集めよう'],
    ['ポーンがクイーンに進化!', '最後の列に着いたらキラキラ'],
    ['毎日新しいパズル', '🔥 連続記録をつなげよう'],
    ['チェスがすぐ覚えられる', 'レッスン・パズル・対戦をオフラインで'],
  ],
  es: [
    ['Ajedrez rápido 5×5', 'Monstruos adorables en un tablero diminuto'],
    ['Abre tu primera cápsula', 'Tu equipo de monstruos te espera'],
    ['Lucha contra 20 rivales', 'Gana medallas en la Liga Cápsula'],
    ['¡Los peones evolucionan!', 'Llega a la última fila y brilla'],
    ['Un puzzle nuevo cada día', 'Mantén viva tu racha 🔥'],
    ['Aprende ajedrez fácilmente', 'Lecciones, puzzles y partidas sin conexión'],
  ],
  pt: [
    ['Xadrez rápido 5×5', 'Monstrinhos fofos num tabuleiro minúsculo'],
    ['Abra sua primeira cápsula', 'Seu time de monstrinhos espera por você'],
    ['Enfrente 20 rivais', 'Ganhe medalhas na Liga Cápsula'],
    ['Os peões evoluem!', 'Chegue à última fileira e brilhe'],
    ['Um puzzle novo todo dia', 'Mantenha sua sequência 🔥'],
    ['Aprenda xadrez fácil', 'Lições, puzzles e partidas offline'],
  ],
  de: [
    ['Schnelles 5×5-Schach', 'Süße Monster auf einem winzigen Brett'],
    ['Öffne deine erste Kapsel', 'Dein Monster-Team wartet schon'],
    ['Besiege 20 Rivalen', 'Sammle Abzeichen in der Kapsel-Liga'],
    ['Bauern werden zur Dame!', 'Erreiche die letzte Reihe und funkle'],
    ['Jeden Tag ein neues Rätsel', 'Halte deine 🔥 Serie'],
    ['Schach lernen leicht gemacht', 'Lektionen, Rätsel und freies Spiel – offline'],
  ],
  fr: [
    ['Échecs express en 5×5', 'D’adorables monstres sur un petit plateau'],
    ['Ouvre ta première capsule', 'Ton équipe de monstres t’attend'],
    ['Affronte 20 rivaux', 'Gagne des badges dans la Ligue Capsule'],
    ['Les pions évoluent !', 'Atteins la dernière rangée et brille'],
    ['Un nouveau puzzle chaque jour', 'Garde ta série 🔥'],
    ['Apprends les échecs facilement', 'Leçons, puzzles et parties hors ligne'],
  ],
};

// 한국어·일본어는 글자 수로 크기를 정해 한 줄에 맞추고, 라틴 문자는 길이 구간별로
const titleSize = (locale, title) =>
  locale === 'ko' || locale === 'ja'
    ? Math.round(Math.max(70, Math.min(96, 940 / [...title].length)))
    : title.length > 24 ? 76 : title.length > 18 ? 86 : 96;
// 한국어만 단어 단위 줄바꿈 (일본어에 keep-all을 쓰면 줄이 아예 안 바뀌어 넘침)
const wordBreak = locale => (locale === 'ko' ? 'keep-all' : 'normal');

const html = ({ locale, font, title, sub, shot, deco, index }) => `<!doctype html><html><head><meta charset="utf-8">${FONT_LINK}<style>
  * { box-sizing: border-box; margin: 0; }
  body { width: ${size.width}px; height: ${size.height}px; overflow: hidden; position: relative; font-family: '${font}', 'Jua', sans-serif; color: ${INK};
         background: ${index % 2 ? TEAMS.b.body : TEAMS.w.body}; }
  .band { position: absolute; left: ${band.left}px; top: ${band.top}px; width: ${band.width}px; height: ${band.height}px; background: ${index % 2 ? TEAMS.w.body : TEAMS.b.body};
          border-bottom: ${u(12)}px solid ${INK}; transform: rotate(-9deg); }
  .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.16) ${u(4)}px, transparent ${u(4.5)}px); background-size: ${u(34)}px ${u(34)}px; }
  .head { position: absolute; left: ${u(50)}px; right: ${u(50)}px; top: ${head.top}px; height: ${head.height}px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: ${u(22)}px; text-align: center; }
  .title { font-weight: ${font === 'Fredoka' ? 700 : 400}; font-size: ${u(titleSize(locale, title))}px; line-height: 1.12; color: #fff; -webkit-text-stroke: ${u(14)}px ${INK}; paint-order: stroke fill;
           text-shadow: 0 ${u(10)}px 0 ${INK}; word-break: ${wordBreak(locale)}; line-break: strict; text-wrap: balance; }
  .sub { font-weight: ${font === 'Fredoka' ? 600 : 400}; background: #fff; border: ${u(5)}px solid ${INK}; border-bottom-width: ${u(10)}px; border-radius: ${u(26)}px; padding: ${u(10)}px ${u(26)}px; font-size: ${u(38)}px; line-height: 1.25; max-width: ${u(980)}px; word-break: ${wordBreak(locale)}; line-break: strict; text-wrap: balance; }
  .phone { position: absolute; left: ${phone.left}px; top: ${phone.top}px; width: ${phone.width}px; height: ${phone.height}px; border: ${u(14)}px solid ${INK}; border-radius: ${u(72)}px; overflow: hidden;
           background: #fff; box-shadow: 0 ${u(22)}px 0 rgba(46,42,58,.35); }
  .phone img { width: 100%; height: 100%; display: block; }
  .p { position: absolute; filter: drop-shadow(0 ${u(10)}px 0 rgba(46,42,58,.3)); }
  .spark { position: absolute; font-family: 'Fredoka'; font-weight: 700; color: ${GOLD}; -webkit-text-stroke: ${u(4)}px ${INK}; paint-order: stroke fill; }
</style></head><body>
  <div class="band"></div><div class="dots"></div>
  <div class="head"><div class="title">${title}</div><div class="sub">${sub}</div></div>
  <div class="phone"><img src="data:image/png;base64,${shot}"></div>
  <div class="p" style="left:${u(-34)}px; top:${phone.top + phone.height - u(340)}px">${piece(deco[0][0], deco[0][1], u(300))}</div>
  <div class="p" style="right:${u(-40)}px; top:${phone.top + u(30)}px">${piece(deco[1][0], deco[1][1], u(250))}</div>
  <div class="spark" style="left:${u(70)}px; top:${phone.top + u(30)}px; font-size:${u(80)}px">✦</div>
  <div class="spark" style="right:${u(90)}px; top:${phone.top + phone.height - u(140)}px; font-size:${u(64)}px">✦</div>
</body></html>`;

for (const locale of LOCALES) {
  const outDir = join(ROOT, 'assets', 'store', ...LAYOUT.out, locale);
  mkdirSync(outDir, { recursive: true });
  for (const [index, { file, deco }] of SHOTS.entries()) {
    const [title, sub] = CAPTIONS[locale][index];
    const shot = readFileSync(join(ROOT, 'assets', 'store', ...LAYOUT.raw, locale, `${file}.png`)).toString('base64');
    const out = join(outDir, `${String(index + 1).padStart(2, '0')}.png`);
    await renderHtml(html({ locale, font: FONT[locale] ?? 'Fredoka', title, sub, shot, deco, index }), out, { ...size, scale: 1 });
    console.log(`✓ ${locale}/${String(index + 1).padStart(2, '0')}.png  ${title}`);
  }
}
await closeRenderer();
