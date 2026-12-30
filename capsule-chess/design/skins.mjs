// 기존 얼굴과 체스 기호는 그대로 두고 몸 뒤와 앞에 각각 의상을 그린다.
import { INK, GOLD } from './creatures.mjs';

const path = (d, fill, width = 3.5, ink = INK) =>
  `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const mirror = art => art + `<g transform="translate(100 0) scale(-1 1)">${art}</g>`;
const place = (x, y, scale, art) => `<g transform="translate(${x} ${y}) scale(${scale})">${art}</g>`;
const star = (x, y, scale = 1) => place(x, y, scale,
  path('M0 -12 L4 -4 L13 -3 L6 3 L8 12 L0 7 L-8 12 L-6 3 L-13 -3 L-4 -4Z', GOLD, 3) +
  path('M0 -7 L2 -1 L-5 1Z', '#FFF9CD', 0));
const glint = (x, y) => place(x, y, 1, path('M0 -8 Q1 -1 6 0 Q1 1 0 8 Q-1 1 -6 0 Q-1 -1 0 -8Z', '#FFF5AB', 2.4));

function stellar(team, type) {
  const blue = team === 'w';
  const colors = blue ? { body: '#54BFFF', shade: '#2C54C7' } : { body: '#FF747A', shade: '#B52C51' };
  const dark = blue ? '#313874' : '#782C53';
  const cape = path('M36 54 Q22 59 13 85 L31 82 L37 91 L63 91 L69 82 L87 85 Q78 59 64 54Z', dark, 4) +
    mirror(path('M18 80 L29 74', 'none', 3, GOLD));
  const wing = path('M34 39 Q24 39 14 26 Q10 38 18 43 L14 44 Q19 52 31 51Z', '#FFFFF6') +
    path('M20 39 L27 44', 'none', 2.8, '#9FBEE8');
  const gear = {
    K: mirror(wing) + glint(22, 13),
    Q: mirror(wing) + glint(80, 13),
    B: mirror(wing) + star(50, 12, 0.77),
    N: path('M56 25 Q69 6 87 12 L79 19 L88 22 Q78 33 66 35Z', GOLD) + star(64, 25, 0.68),
    P: path('M28 35 Q25 9 50 10 Q75 9 72 35 Q51 24 28 35Z', colors.shade) +
      path('M29 32 Q50 22 71 32', 'none', 3, GOLD) + star(50, 17, 0.9),
    R: path('M29 39 H71 V47 H29Z', GOLD, 3) + star(50, 40, 0.75),
  };
  const mantle = mirror(path('M50 67 Q23 47 21 70 L28 78 L43 72Z', GOLD) +
    path('M26 68 Q26 59 40 66 L30 71Z', '#FFF3AD', 0)) + star(50, 70, 0.94);
  return { colors, back: cape, front: gear[type] + (type === 'R'
    ? path('M31 81 H69 V88 Q50 94 31 88Z', dark, 3) + star(50, 85, 0.65)
    : mantle) };
}

const leaf = (x, y, scale, tilt, fill = '#80DC66') => place(x, y, scale, `<g transform="rotate(${tilt})">` +
  path('M0 0 Q-18 -8 -5 -30 Q14 -16 0 0Z', fill, 3.5) +
  path('M0 -2 L-3 -16', 'none', 2.6, '#27684A') + '</g>');
const flower = (x, y, scale) => place(x, y, scale,
  path('M0 -8 C7 -17 13 -7 9 -3 C18 1 11 11 5 7 C5 16 -6 16 -6 7 C-14 10 -17 -1 -9 -3 C-14 -10 -3 -16 0 -8Z', '#FFFBE2', 3) +
  `<circle cx="0" cy="0" r="4.7" fill="${GOLD}" stroke="${INK}" stroke-width="2.5"/>`);
function grove(team, type) {
  const colors = team === 'w' ? { body: '#73D5FF', shade: '#328ACD' } : { body: '#FF8C76', shade: '#DE4F40' };
  const mint = '#4AC993';
  const sprout = (x, y, scale) => leaf(x, y, scale, -45, mint) + leaf(x, y, scale, 65);
  const hat = {
    K: leaf(30, 36, 0.8, -35) + flower(29, 33, 0.72),
    Q: leaf(68, 34, 0.8, 55) + flower(69, 32, 0.8),
    N: sprout(62, 26, 0.83) + flower(65, 29, 0.72),
    R: sprout(41, 29, 0.85) + flower(33, 38, 0.9),
    B: leaf(50, 14, 0.77, 85) + flower(50, 12, 0.75),
    P: sprout(50, 20, 0.87) + path('M46 21 Q50 16 54 21', 'none', 3),
  };
  const tail = path('M35 62 Q17 53 9 66 L18 67 L14 77 Q25 78 35 62Z', mint);
  const scarf = path('M31 58 Q50 67 69 58 L72 69 Q51 79 28 69Z', '#98E467') +
    path('M55 68 L66 65', 'none', 3, '#EAFFC0') + flower(34, 68, 0.84);
  const leaves = mirror(leaf(35, 87, 1.03, -35, mint) + leaf(35, 87, 0.9, -82));
  return { colors, back: type === 'R' ? leaves : tail, front: hat[type] + (type === 'R'
    ? path('M31 80 Q51 85 69 80 V88 Q50 93 31 88Z', mint, 3) + flower(66, 83, 0.63) : scarf) };
}

export const COSTUMES = { stellar, grove };
