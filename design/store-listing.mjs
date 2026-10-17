// 스토어 등록용 휴대폰 스크린샷(1080x1920): 큰 제목 + 휴대폰 틀 안의 실제 앱 화면 + 몬스터 장식
// 먼저 node scripts/store-screenshots.mjs 로 원본 화면을 찍은 뒤 실행:  node design/store-listing.mjs [언어 하나만]
// → assets/store/listing/<언어>/01~06.png  (첫 장이 검색 결과에서 가장 많이 보이므로 "3분 체스" 배틀 화면부터)
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOLD, INK, TEAMS, piece } from './creatures.mjs';
import { FONT_LINK, closeRenderer, renderHtml } from './render.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LOCALES = process.argv[2] ? [process.argv[2]] : ['ko', 'en', 'ja', 'es', 'pt', 'de', 'fr'];
const FONT = { ko: 'Jua', ja: 'Mochiy Pop One' };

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
    ['3분이면 끝나는 체스', '5×5 작은 판 위의 귀여운 몬스터들'],
    ['첫 캡슐을 열어 봐요', '나만의 몬스터 팀이 기다려요'],
    ['라이벌 20명과 배틀', '캡슐 리그에서 배지를 모아요'],
    ['폰이 퀸으로 진화!', '끝 줄에 닿으면 반짝반짝'],
    ['매일 새로운 퍼즐', '🔥 연속 기록을 이어 가요'],
    ['체스를 쉽게 배워요', '레슨·퍼즐·자유 대전, 오프라인으로'],
  ],
  en: [
    ['Chess in 3 minutes', 'Cute monsters on a tiny 5×5 board'],
    ['Open your first capsule', 'Your monster team is waiting'],
    ['Battle 20 rivals', 'Collect badges in the Capsule League'],
    ['Pawns evolve into queens!', 'Reach the last row and sparkle'],
    ['A new puzzle every day', 'Keep your 🔥 streak alive'],
    ['Learn chess the easy way', 'Lessons, puzzles and free play, offline'],
  ],
  ja: [
    ['3分で決着!ミニチェス', '5×5の小さな盤にかわいいモンスター'],
    ['カプセルを開けよう!', 'きみのモンスターチームが待ってる'],
    ['ライバル20人とバトル', 'カプセルリーグでバッジを集めよう'],
    ['ポーンがクイーンに進化!', '最後の列に着いたらキラキラ'],
    ['毎日新しいパズル', '🔥 連続記録をつなげよう'],
    ['チェスがすぐ覚えられる', 'レッスン・パズル・対戦をオフラインで'],
  ],
  es: [
    ['Ajedrez en 3 minutos', 'Monstruos adorables en un tablero de 5×5'],
    ['Abre tu primera cápsula', 'Tu equipo de monstruos te espera'],
    ['Lucha contra 20 rivales', 'Gana medallas en la Liga Cápsula'],
    ['¡Los peones evolucionan!', 'Llega a la última fila y brilla'],
    ['Un puzzle nuevo cada día', 'Mantén viva tu racha 🔥'],
    ['Aprende ajedrez fácilmente', 'Lecciones, puzzles y partidas sin conexión'],
  ],
  pt: [
    ['Xadrez em 3 minutos', 'Monstrinhos fofos num tabuleiro 5×5'],
    ['Abra sua primeira cápsula', 'Seu time de monstrinhos espera por você'],
    ['Enfrente 20 rivais', 'Ganhe medalhas na Liga Cápsula'],
    ['Os peões evoluem!', 'Chegue à última fileira e brilhe'],
    ['Um puzzle novo todo dia', 'Mantenha sua sequência 🔥'],
    ['Aprenda xadrez fácil', 'Lições, puzzles e partidas offline'],
  ],
  de: [
    ['Schach in 3 Minuten', 'Süße Monster auf einem 5×5-Brett'],
    ['Öffne deine erste Kapsel', 'Dein Monster-Team wartet schon'],
    ['Besiege 20 Rivalen', 'Sammle Abzeichen in der Kapsel-Liga'],
    ['Bauern werden zur Dame!', 'Erreiche die letzte Reihe und funkle'],
    ['Jeden Tag ein neues Rätsel', 'Halte deine 🔥 Serie'],
    ['Schach lernen leicht gemacht', 'Lektionen, Rätsel und freies Spiel – offline'],
  ],
  fr: [
    ['Les échecs en 3 minutes', 'D’adorables monstres sur un plateau 5×5'],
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
  body { width: 1080px; height: 1920px; overflow: hidden; position: relative; font-family: '${font}', 'Jua', sans-serif; color: ${INK};
         background: ${index % 2 ? TEAMS.b.body : TEAMS.w.body}; }
  .band { position: absolute; left: -300px; top: -620px; width: 1700px; height: 1080px; background: ${index % 2 ? TEAMS.w.body : TEAMS.b.body};
          border-bottom: 12px solid ${INK}; transform: rotate(-9deg); }
  .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.16) 4px, transparent 4.5px); background-size: 34px 34px; }
  .head { position: absolute; left: 50px; right: 50px; top: 64px; height: 330px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 22px; text-align: center; }
  .title { font-weight: ${font === 'Fredoka' ? 700 : 400}; font-size: ${titleSize(locale, title)}px; line-height: 1.12; color: #fff; -webkit-text-stroke: 14px ${INK}; paint-order: stroke fill;
           text-shadow: 0 10px 0 ${INK}; word-break: ${wordBreak(locale)}; line-break: strict; text-wrap: balance; }
  .sub { font-weight: ${font === 'Fredoka' ? 600 : 400}; background: #fff; border: 5px solid ${INK}; border-bottom-width: 10px; border-radius: 26px; padding: 10px 26px; font-size: 38px; line-height: 1.25; max-width: 980px; word-break: ${wordBreak(locale)}; line-break: strict; text-wrap: balance; }
  .phone { position: absolute; left: 190px; top: 440px; width: 700px; height: 1400px; border: 14px solid ${INK}; border-radius: 72px; overflow: hidden;
           background: #fff; box-shadow: 0 22px 0 rgba(46,42,58,.35); }
  .phone img { width: 100%; height: 100%; display: block; }
  .p { position: absolute; filter: drop-shadow(0 10px 0 rgba(46,42,58,.3)); }
  .spark { position: absolute; font-family: 'Fredoka'; font-weight: 700; color: ${GOLD}; -webkit-text-stroke: 4px ${INK}; paint-order: stroke fill; }
</style></head><body>
  <div class="band"></div><div class="dots"></div>
  <div class="head"><div class="title">${title}</div><div class="sub">${sub}</div></div>
  <div class="phone"><img src="data:image/png;base64,${shot}"></div>
  <div class="p" style="left:-34px; top:1500px">${piece(deco[0][0], deco[0][1], 300)}</div>
  <div class="p" style="right:-40px; top:470px">${piece(deco[1][0], deco[1][1], 250)}</div>
  <div class="spark" style="left:70px; top:470px; font-size:80px">✦</div>
  <div class="spark" style="right:90px; top:1700px; font-size:64px">✦</div>
</body></html>`;

for (const locale of LOCALES) {
  const outDir = join(ROOT, 'assets', 'store', 'listing', locale);
  mkdirSync(outDir, { recursive: true });
  for (const [index, { file, deco }] of SHOTS.entries()) {
    const [title, sub] = CAPTIONS[locale][index];
    const shot = readFileSync(join(ROOT, 'assets', 'store', 'screenshots', locale, `${file}.png`)).toString('base64');
    const out = join(outDir, `${String(index + 1).padStart(2, '0')}.png`);
    await renderHtml(html({ locale, font: FONT[locale] ?? 'Fredoka', title, sub, shot, deco, index }), out, { width: 1080, height: 1920, scale: 1 });
    console.log(`✓ ${locale}/${String(index + 1).padStart(2, '0')}.png  ${title}`);
  }
}
await closeRenderer();
