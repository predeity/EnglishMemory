// 50개 문단 데이터 검사: 단어 수, 문장·해석 개수, chunks 범위, 문법 표현 포함 여부
import { readFileSync, existsSync } from 'node:fs';

const LIMITS = { 1: [80, 100], 2: [90, 110], 3: [90, 110], 4: [100, 120], 5: [100, 120] };
const errors = [];
const all = [];
for (let s = 1; s <= 5; s++) {
  const f = new URL(`../content/stage-${s}.json`, import.meta.url);
  if (!existsSync(f)) { errors.push(`stage-${s}.json 없음`); continue; }
  all.push(...JSON.parse(readFileSync(f, 'utf8')));
}
const ids = all.map(p => p.id).sort((a, b) => a - b);
if (ids.join() !== Array.from({ length: 50 }, (_, i) => i + 1).join()) errors.push(`id가 1..50이 아님: ${ids.join(',')}`);
for (const p of all) {
  const tag = `#${p.id} ${p.title}`;
  const words = p.sentences.join(' ').split(/\s+/).filter(Boolean).length;
  const [lo, hi] = LIMITS[p.stage] ?? [0, 120];
  if (words < lo - 5 || words > Math.min(hi, 120)) errors.push(`${tag}: 단어 수 ${words} (기준 ${lo}–${hi})`);
  if (p.sentences.length !== p.translations.length) errors.push(`${tag}: 문장 ${p.sentences.length} ≠ 해석 ${p.translations.length}`);
  let next = 1;
  for (const [a, b] of p.chunks) { if (a !== next || b < a) errors.push(`${tag}: chunks 순서 오류`); next = b + 1; }
  if (next - 1 !== p.sentences.length) errors.push(`${tag}: chunks가 문장 전체를 덮지 않음`);
  for (const g of p.grammar) if (!p.sentences.some(s => s.includes(g.expr))) errors.push(`${tag}: 문법 표현 없음 "${g.expr}"`);
  if (p.sentences.some(s => /["“”;—]/.test(s))) errors.push(`${tag}: 금지 문장부호`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${all.length}개 문단 검사 통과`);
