// GitHub Pages에서 새로고침과 직접 링크도 200으로 열리도록 각 경로에 같은 앱을 둔다.
// 체험판 범위 밖의 대국과 퍼즐은 앱 안의 DemoGate가 계속 안내한다.
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { STAGES } from '../src/campaign/stages.ts';
import practice from '../src/puzzles/practice.json' with { type: 'json' };
import { LESSONS } from '../src/tutorial/lessons.ts';

const output = process.argv[2] ?? 'dist';
const routes = new Set();
for (const file of readdirSync('app', { recursive: true })) {
  const route = file.split(sep).join('/').replace(/\.tsx$/, '');
  if (!file.endsWith('.tsx') || route === 'index' || route.includes('[') || route.endsWith('_layout')) continue;
  routes.add(route);
  if (route.endsWith('/index')) routes.add(route.slice(0, -'/index'.length));
}
for (const { id } of STAGES) routes.add('campaign/' + id);
for (const { id } of LESSONS) routes.add('learn/' + id);
for (const i of practice.puzzles.keys()) routes.add('practice/' + (i + 1));

for (const route of routes) {
  const target = join(output, route + '.html');
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(output, 'index.html'), target);
}
console.log('Pages routes:', routes.size);
