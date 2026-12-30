// 넓은 미리보기와 세로로 잘리는 진화 화면이 함께 쓰는 배경.
import { path as p, ellipse as e, line, group, svg } from './vector.mjs';

const sky = color => p('M0 0 H600 V360 H0Z', color);
const cloud = (x, y, s) => group(`translate(${x} ${y}) scale(${s})`,
  p('M0 0 C-13 -2 -9 -20 6 -19 C8 -48 48 -48 52 -20 Q70 -24 73 -10 Q74 0 61 0Z', '#FFFDF3'));
const tuft = (x, y, color) => group(`translate(${x} ${y})`,
  line('M-6 0 L-11 -8 M0 -2 L1 -13 M7 0 L13 -6', color, 4));

function hills() {
  return sky('#FFEBBF') + e(501, 54, 30, 30, '#FFC46D') +
    cloud(38, 75, 1.1) + cloud(513, 86, .72) +
    e(318, 104, 9, 8, '#FFFEED') + e(337, 84, 12, 10, '#FFFEED') +
    p('M177 248 Q237 214 274 132 Q278 123 288 125 L322 125 Q332 125 334 137 Q351 212 421 248Z', '#F6AD75') +
    p('M261 158 L274 132 Q278 123 288 125 L322 125 Q332 125 334 137 L341 162 Q326 166 316 151 Q307 173 289 151 Q276 169 261 158', '#FFF8DA') +
    p('M0 172 Q94 145 225 236 Q521 170 600 139 V360 H0Z', '#E7C880') +
    p('M0 244 Q176 187 382 240 Q497 209 600 238 V360 H0Z', '#FADE98') +
    tuft(39, 281, '#D8AB5A') + tuft(231, 334, '#D8AB5A') + tuft(553, 315, '#D8AB5A');
}

function moon() {
  const petal = (x, y, angle) => group(`translate(${x} ${y}) rotate(${angle})`,
    p('M0 0 Q-18 -11 -5 -20 L0 -17 L5 -20 Q18 -11 0 0', '#FFFAE9'));
  return sky('#DBD6FC') +
    p('M75 20 A33 33 0 1 0 99 62 Q62 65 75 20', '#FFF8CD') +
    petal(526, 56, 48) + petal(564, 92, -14) + petal(259, 123, -31) +
    p('M0 220 Q63 165 182 209 Q320 165 383 206 Q500 133 600 176 V360 H0Z', '#BCB2E6') +
    p('M0 224 Q-3 136 38 171 Q60 142 93 200 Q140 235 237 226 Q269 176 299 215 Q318 162 354 215 Q534 252 555 187 Q587 156 600 178 V360 H0Z', '#A89FD5') +
    p('M0 243 Q142 211 324 245 Q483 205 600 238 V360 H0Z', '#F1D7EC') +
    e(51, 315, 10, 4, '#FFA9BE') + e(75, 309, 7, 4, '#FFF3E8') +
    e(514, 328, 10, 4, '#FFA9BE') + e(404, 317, 7, 3, '#FFF3E8') +
    petal(560, 270, 55) + petal(235, 315, -32);
}

function town() {
  const house = (x, y, color) => group(`translate(${x} ${y})`,
    p('M0 0 L29 -24 L58 0 V72 H0Z', color) + e(29, 11, 7, 7, '#FFFADB'));
  return sky('#C9EFED') + cloud(31, 71, .87) + cloud(302, 164, .75) + cloud(503, 104, 1.17) +
    '<g stroke-dasharray="6 10">' + line('M215 97 Q345 162 478 51', '#77C2BA', 3) + '</g>' +
    p('M463 34 L540 15 L507 68 L495 50Z', '#FE956E') +
    p('M495 50 L540 15 L486 44Z', '#FFFCDA') + p('M495 50 L507 68 L494 63Z', '#DC7563') +
    p('M0 189 Q90 172 302 231 Q539 154 600 178 V360 H0Z', '#A9DCD6') +
    house(-12, 199, '#88C5C5') + house(254, 216, '#83C4C5') + house(318, 198, '#FFF2BD') +
    house(551, 209, '#9ABCCD') +
    p('M0 246 Q120 212 300 244 Q463 220 600 240 V360 H0Z', '#B9E2D9') +
    line('M18 314 H50 M72 329 H82 M383 314 H411 M539 310 H555', '#8DCEC1', 6);
}

export function stageSvg(id) {
  const stages = { dragon: hills, fox: moon, mech: town };
  return svg(1080, 648, 600, 360, stages[id]());
}

export function sparkSvg(id) {
  const symbols = {
    dragon: p('M29 5 Q60 29 51 45 C41 68 10 61 11 39 Q12 30 20 23 L23 31 Q31 18 29 5Z', '#FFA060', 4) +
      p('M33 30 Q47 47 34 51 Q15 52 33 30', '#FFF4AE'),
    fox: p('M31 58 Q0 37 11 13 Q17 4 31 15 Q45 4 52 13 Q64 37 31 58Z', '#FFACBE', 4) +
      line('M31 46 L31 36', '#FFE7DA', 5),
    mech: p('M30 5 H53 L37 27 H52 L18 59 L25 36 H11Z', '#FFDA58', 4),
  };
  return svg(96, 96, 64, 64, symbols[id]);
}
