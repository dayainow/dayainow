// 공통 SVG 도형. 브라우저 렌더러에서 원화, 배경, 파티클을 같은 방식으로 출력한다.
import { INK } from './creatures.mjs';

const stroke = (w, ink = INK) => w ? `stroke="${ink}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : '';
export const svg = (w, h, x, y, art) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${x} ${y}">${art}</svg>`;
export const path = (d, fill, w = 0, ink) => `<path d="${d}" fill="${fill}" ${stroke(w, ink)}/>`;
export const line = (d, ink, w) => path(d, 'none', w, ink);
export const ellipse = (x, y, rx, ry, fill, w, ink) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${stroke(w, ink)}/>`;
export const group = (transform, body, opacity = 1) => `<g transform="${transform}" opacity="${opacity}">${body}</g>`;
export const mirror = body => body + group('translate(100 0) scale(-1 1)', body);
