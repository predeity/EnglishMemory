// 자동 채점: 원문과 답안을 단어 단위로 정렬(편집 거리)해 비교한다.
// 대소문자·문장부호·축약형 차이(I've = I have)는 틀린 것으로 보지 않는다.

export type WordStatus = 'ok' | 'wrong' | 'missing';

export interface GradedWord {
  text: string; // 원문에 보이는 그대로의 단어 (문장부호 포함)
  status: WordStatus;
  typed?: string; // 틀린 경우 사용자가 쓴 단어
}

export interface GradeResult {
  words: GradedWord[]; // 원문 단어 순서대로
  extras: { afterIndex: number; text: string }[]; // 답안에만 있는 단어 (원문 단어 afterIndex 뒤)
  correct: number;
  total: number;
  accuracy: number; // 0~100, 힌트 감점 전
}

interface Tok {
  norm: string;
  src: number; // 원래 단어(표시 단위) 인덱스
}

const CONTRACTIONS: [RegExp, string][] = [
  [/\bcan't\b/g, 'can not'],
  [/\bcannot\b/g, 'can not'],
  [/\bwon't\b/g, 'will not'],
  [/\bshan't\b/g, 'shall not'],
  [/\bain't\b/g, 'am not'],
  [/\blet's\b/g, 'let us'],
  [/n't\b/g, ' not'],
  [/'re\b/g, ' are'],
  [/'ve\b/g, ' have'],
  [/'ll\b/g, ' will'],
  [/'m\b/g, ' am'],
  [/'d\b/g, ' _d'], // had / would
  [/'s\b/g, ' _s'], // is / has / 소유격
];

// 'd, 's 처럼 뜻이 여럿인 축약형은 풀어 쓴 어떤 형태와도 같다고 본다.
const AMBIGUOUS: Record<string, string[]> = {
  _d: ['had', 'would'],
  _s: ['is', 'has', 'us'],
};

function eq(a: string, b: string): boolean {
  if (a === b) return true;
  if (AMBIGUOUS[a]?.includes(b)) return true;
  if (AMBIGUOUS[b]?.includes(a)) return true;
  return false;
}

function normWord(w: string): string[] {
  let s = w
    .toLowerCase()
    .replace(/[‘’`´]/g, "'")
    .replace(/[“”]/g, '"');
  for (const [re, rep] of CONTRACTIONS) s = s.replace(re, rep);
  return s
    .replace(/[^a-z0-9_' -]/g, ' ')
    .replace(/-/g, ' ')
    .replace(/'/g, '')
    .split(/\s+/)
    .filter(Boolean);
}

export function splitWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function tokenize(text: string): { display: string[]; toks: Tok[] } {
  const display = splitWords(text);
  const toks: Tok[] = [];
  display.forEach((w, i) => normWord(w).forEach(n => toks.push({ norm: n, src: i })));
  return { display, toks };
}

export function grade(original: string, answer: string): GradeResult {
  const o = tokenize(original);
  const a = tokenize(answer);
  const n = o.toks.length;
  const m = a.toks.length;

  // 편집 거리 표 (치환 비용 1, 삽입/삭제 비용 1)
  const d: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const same = eq(o.toks[i - 1].norm, a.toks[j - 1].norm);
      d[i][j] = Math.min(d[i - 1][j - 1] + (same ? 0 : 1), d[i - 1][j] + 1, d[i][j - 1] + 1);
    }
  }

  // 역추적
  const tokStatus: WordStatus[] = new Array(n).fill('missing');
  const tokTyped: (string | undefined)[] = new Array(n).fill(undefined);
  const extraToks: { afterTok: number; src: number }[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0) {
      const same = eq(o.toks[i - 1].norm, a.toks[j - 1].norm);
      if (d[i][j] === d[i - 1][j - 1] + (same ? 0 : 1)) {
        tokStatus[i - 1] = same ? 'ok' : 'wrong';
        if (!same) tokTyped[i - 1] = a.display[a.toks[j - 1].src];
        i--;
        j--;
        continue;
      }
    }
    if (i > 0 && d[i][j] === d[i - 1][j] + 1) {
      tokStatus[i - 1] = 'missing';
      i--;
    } else {
      extraToks.push({ afterTok: i - 1, src: a.toks[j - 1].src });
      j--;
    }
  }

  // 표시 단어 단위로 합치기: 모든 토큰이 맞아야 ok
  const words: GradedWord[] = o.display.map(text => ({ text, status: 'ok' as WordStatus }));
  o.toks.forEach((t, k) => {
    const w = words[t.src];
    if (tokStatus[k] === 'wrong') {
      w.status = 'wrong';
      w.typed = tokTyped[k];
    } else if (tokStatus[k] === 'missing' && w.status === 'ok') {
      w.status = 'missing';
    }
  });

  // 답안에만 있는 단어 (같은 답안 단어는 한 번만)
  const seen = new Set<number>();
  const extras = extraToks
    .reverse()
    .filter(e => (seen.has(e.src) ? false : (seen.add(e.src), true)))
    .map(e => ({ afterIndex: e.afterTok >= 0 ? o.toks[e.afterTok].src : -1, text: a.display[e.src] }));

  const correct = tokStatus.filter(s => s === 'ok').length;
  const extraCount = extraToks.length;
  const denom = n + extraCount;
  const accuracy = denom === 0 ? 100 : Math.round((correct / denom) * 1000) / 10;
  return { words, extras, correct, total: n, accuracy };
}

export const HINT_PENALTY = 2;

export function finalScore(accuracy: number, hints: number): number {
  return Math.max(0, Math.round((accuracy - hints * HINT_PENALTY) * 10) / 10);
}

export type Grade = 'A' | 'B' | 'C' | 'D';

export function letter(score: number): Grade {
  if (score >= 95) return 'A';
  if (score >= 85) return 'B';
  if (score >= 70) return 'C';
  return 'D';
}

export const GRADE_TEXT: Record<Grade, string> = {
  A: '완벽히 외움',
  B: '거의 외움, 일부 단어 실수',
  C: '흐름은 기억, 문장 구조 불안정',
  D: '다시 암기 필요',
};

/** 원문의 i번째 표시 단어의 힌트: 첫 글자 + 밑줄 */
export function hintFor(original: string, typedSoFar: string): string | null {
  const orig = splitWords(original);
  const idx = splitWords(typedSoFar).length;
  if (idx >= orig.length) return null;
  const w = orig[idx].replace(/[.,!?]+$/, '');
  return w[0] + '_'.repeat(Math.max(0, w.length - 1));
}
