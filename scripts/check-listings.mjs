// docs/store/listings.md의 스토어 문구가 글자 수 제한 안인지 확인
// 사용: node scripts/check-listings.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIMITS = {
  'Play 앱 이름': 30,
  'Play 간단한 설명': 80,
  'Play 자세한 설명': 4000,
  'App Store 이름': 30,
  'App Store 부제': 30,
  'App Store 키워드': 100,
  'App Store 프로모션 텍스트': 170,
};
const LANGUAGES = ['ko', 'en', 'ja', 'es', 'pt', 'de', 'fr'];

const text = readFileSync(join(ROOT, 'docs', 'store', 'listings.md'), 'utf8').replace(/\r\n/g, '\n');
const sections = text.split(/\n## /).slice(1);
let failed = 0;

for (const language of LANGUAGES) {
  const section = sections.find(s => s.startsWith(`${language} `));
  if (!section) {
    console.log(`✗ ${language}: 언어 항목이 없음`);
    failed++;
    continue;
  }
  const report = [];
  for (const [label, limit] of Object.entries(LIMITS)) {
    const match = section.match(new RegExp(`\\*\\*${label}\\*\\*\\n\`\`\`\\n([\\s\\S]*?)\\n\`\`\``));
    if (!match) {
      report.push(`${label} 없음`);
      failed++;
      continue;
    }
    const length = [...match[1]].length;
    if (length > limit) {
      report.push(`${label} ${length}/${limit} 초과`);
      failed++;
    } else if (label !== 'Play 자세한 설명') {
      report.push(`${label.replace(/^(Play|App Store) /, m => (m.startsWith('Play') ? 'P:' : 'A:'))} ${length}/${limit}`);
    }
    // 키워드는 쉼표 뒤 공백 없이, 같은 단어 반복 없이
    if (label === 'App Store 키워드') {
      const words = match[1].split(',');
      if (words.some(w => w !== w.trim())) report.push('키워드 공백');
      if (new Set(words).size !== words.length) report.push('키워드 중복');
    }
  }
  const ok = !report.some(r => /초과|없음|공백|중복/.test(r));
  console.log(`${ok ? '✓' : '✗'} ${language}  ${report.join(' · ')}`);
}

process.exit(failed ? 1 : 0);
