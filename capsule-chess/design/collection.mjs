// 기본 캡슐과 같은 100칸 원화, 같은 팀 색과 외곽선. 작은 판에서도 모자로 역할을 읽는다.
import { GOLD, INK, TEAMS } from './creatures.mjs';
import { path as p, ellipse as e, line, group, mirror, svg } from './vector.mjs';

const cream = '#FFF6DE';
const pink = '#FFA7B0';
const outline = 4;
const eye = (x, y) => e(x, y, 3.4, 4.4, INK) + e(x + 1, y - 1.6, 1.2, 1.2, 'white');
const arc = (x, y) => group(`translate(${x} ${y})`, line('M-4 1 Q0 -5 4 1', INK, 3));

function eyes(t, role, y) {
  const left = role === 'B' ? arc(37, y) : eye(37, y);
  const right = role === 'Q' || role === 'B' ? arc(63, y) : eye(63, y);
  return left + right + mirror(e(32, y + 6, 4.4, 2.6, t.blush));
}

function hat(t, role) {
  switch (role) {
    case 'K':
      return p('M45 4 H55 V10 H62 V18 H55 V25 H45 V18 H38 V10 H45Z', GOLD, outline) +
        p('M29 34 V26 Q50 18 71 26 V34 Q50 30 29 34Z', GOLD, outline) + e(50, 27, 2.8, 2.8, INK);
    case 'Q':
      return p('M29 33 L26 13 L40 21 L50 7 L60 21 L74 13 L71 33 Q50 29 29 33Z', GOLD, outline) +
        mirror(e(26, 13, 4.2, 4.2, cream, 3)) + e(50, 8, 4.2, 4.2, cream, 3);
    case 'R':
      return p('M26 32 V11 H38 V20 H44 V11 H56 V20 H62 V11 H74 V32 Q50 30 26 32Z', t.shade, outline) +
        line('M32 26 H68', t.light, 3);
    case 'B':
      return p('M29 36 Q28 23 50 9 Q72 23 71 36 Q50 31 29 36Z', t.shade, outline) +
        line('M63 20 L55 27', INK, 4) + e(50, 9, 5, 5, GOLD, 3.5);
  }
  return '';
}

function belly(t) {
  return mirror(e(39, 90, 9, 5.5, t.shade, outline)) +
    p('M38 58 Q26 68 28 86 Q50 94 72 86 Q74 68 62 58Z', t.body, outline) +
    p('M39 87 Q39 69 50 69 Q61 69 61 87 Q50 90 39 87', cream);
}

function dragon(t, role) {
  const horn = p('M25 38 Q13 34 15 14 Q16 11 21 17 Q25 23 35 26Z', cream, 3.5);
  const wing = p('M33 82 Q15 85 13 61 Q24 61 35 73Z', t.shade, 3.6);
  if (role === 'N') {
    const crest = [ [56, 22], [68, 31], [73, 45], [73, 59] ]
      .map(([x, y]) => e(x, y, 8, 8, t.shade, 3.5)).join('');
    return crest + belly(t) +
      p('M43 67 Q22 72 16 59 Q10 46 26 40 Q35 18 53 24 Q77 27 68 64', t.body, outline) +
      p('M39 29 Q30 22 35 12 Q40 10 48 25', cream, 3.6) +
      p('M36 66 C12 73 5 44 23 42 Q39 41 39 55', cream, 3.6) +
      eye(47, 42) + e(54, 50, 5, 3, t.blush) + e(22, 51, 2, 2.5, INK) +
      line('M22 60 Q29 63 34 58', INK, 2.6) +
      p('M54 74 Q59 59 83 56 Q79 80 54 74Z', t.shade, 3.6);
  }
  const head = mirror(horn) +
    p('M20 49 Q20 25 50 25 Q80 25 80 49 Q84 69 50 69 Q16 69 20 49Z', t.body, outline) +
    eyes(t, role, 46) + e(50, 58, 16, 11, cream, 2.8) + mirror(e(45, 54, 1.6, 2, INK)) +
    line('M42 59 Q50 64 58 59', INK, 2.5) +
    (role === 'P' ? '' : p('M51 62 L55 67 L58 59Z', 'white', 1.8));
  if (role === 'P') {
    return group('translate(10 5) scale(.8)', head) +
      p('M27 57 L38 66 L49 60 L60 66 L73 57 Q78 91 50 91 Q22 91 27 57Z', cream, outline) +
      e(42, 76, 4.5, 4.5, t.body) + e(55, 81, 3, 3, t.body);
  }
  return mirror(wing) + belly(t) + head + hat(t, role);
}

function fox(t, role) {
  // 한쪽 어깨 너머로 보이는 꼬리. 끝은 우유색으로 남긴다.
  const tail = p('M54 88 Q62 63 76 62 Q88 59 91 49 C101 79 79 95 54 88Z', t.body, 3.8) +
    p('M77 64 Q86 62 90 55 Q93 69 86 77 L80 71 L77 73Z', cream);
  if (role === 'N') {
    return tail + belly(t) +
      p('M17 52 L30 42 L30 19 Q35 18 46 28 Q51 29 56 32 L74 16 Q79 32 72 45 C80 68 55 75 33 67 Q20 63 17 52Z', t.body, outline) +
      p('M23 53 Q39 54 44 61 Q57 54 72 53 Q68 73 36 66 Q26 62 23 53', cream) +
      p('M61 35 L71 24 Q73 33 69 40Z', pink) +
      eye(41, 43) + e(50, 51, 5, 3, t.blush) + e(19, 52, 5, 4.2, INK) +
      line('M29 59 Q34 63 38 58', INK, 2.4);
  }
  const head = p('M20 45 Q15 29 18 15 Q27 16 39 28 Q50 25 61 28 Q73 16 82 15 Q85 29 80 45 ' +
      'L84 54 Q78 69 50 70 Q22 69 16 54Z', t.body, outline) +
    mirror(p('M23 37 Q20 30 22 22 Q28 25 32 32Z', pink)) +
    p('M19 53 Q37 49 50 55 Q63 49 81 53 Q75 68 50 68 Q25 68 19 53', cream) +
    eyes(t, role, 47) + p('M45 53 Q50 51 55 53 Q55 56 50 58 Q45 56 45 53', INK) +
    line('M43 59 Q46 64 50 58 Q54 64 57 59', INK, 2.4);
  if (role === 'P') {
    return group('translate(10 13) scale(.8)', belly(t) + head +
      p('M27 88 Q21 77 38 76 Q56 79 76 68 Q81 94 49 94 Q32 94 27 88Z', t.body, 4.5) +
      p('M40 79 L47 85 L42 91 Q26 91 29 83 Q30 78 40 79', cream));
  }
  const flower = p('M72 36 C66 28 79 25 79 34 C87 29 91 42 82 42 C87 51 73 52 74 44 C66 49 63 37 72 36Z', cream, 2.6) +
    e(76, 39, 3, 3, GOLD);
  return tail + belly(t) + head + hat(t, role) + (role === 'Q' ? flower : '');
}

function mech(t, role) {
  const aerial = line('M50 36 L58 17', INK, outline) + e(58, 16, 6.3, 6.3, GOLD, outline);
  const body = mirror(p('M27 90 Q27 83 36 83 Q46 83 46 91 V94 H27Z', t.shade, outline)) +
    p('M31 62 H69 V80 Q69 86 63 86 H37 Q31 86 31 80Z', t.body, outline) +
    p('M50 82 C32 73 46 66 50 73 C54 66 68 73 50 82', cream);
  if (role === 'N') {
    return body + group('translate(3 -4)', aerial) +
      p('M34 28 H61 Q75 28 75 42 V62 L64 68 H45 L39 61 H22 Q12 61 12 51 Q12 41 22 41 H27Z', t.body, outline) +
      p('M31 44 L37 34 H51 Q56 34 56 45 Q56 57 50 57 H22 Q16 57 16 51 Q16 44 22 44Z', cream) +
      eye(41, 45) + e(23, 50, 2.2, 2.2, INK) + e(67, 45, 11, 11, t.shade, outline) +
      e(67, 45, 4, 4, GOLD);
  }
  const ears = mirror(p('M22 40 H16 Q11 40 11 45 V54 Q11 60 16 60 H22Z', t.shade, outline));
  const head = ears + p('M19 41 Q19 26 35 26 H65 Q81 26 81 41 V55 Q81 68 66 68 H34 Q19 68 19 55Z', t.body, outline) +
    p('M26 48 Q26 38 36 38 H64 Q74 38 74 48 V52 Q74 62 64 62 H36 Q26 62 26 52Z', cream) +
    eyes(t, role, 49) + line(role === 'R' ? 'M46 54 H54' : 'M46 53 Q50 58 54 53', INK, 2.6);
  if (role === 'P') {
    return group('translate(11 11) scale(.78)', aerial + p('M29 61 L37 78 H63 L71 61Z', t.shade, 4) + head) +
      line('M44 79 H56 M48 86 H52', INK, 3.4);
  }
  return mirror(e(26, 74, 6.5, 8, t.shade, 3.6)) + body + head + hat(t, role);
}

export const FAMILIES = { dragon, fox, mech };

export function collectorPiece(id, side, role, size) {
  const body = FAMILIES[id](TEAMS[side], role);
  let art = body;
  if (role === 'N' && side === 'b') art = group('translate(100 0) scale(-1 1)', body);
  if (role === 'B') art = group('translate(5 0) scale(.9 1)', body);
  if (role === 'R') art = group('translate(-2 6) scale(1.04 .94)', body);
  return svg(size, size, 100, 100, art);
}
