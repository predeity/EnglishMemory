import s1 from '../content/stage-1.json';
import s2 from '../content/stage-2.json';
import s3 from '../content/stage-3.json';
import s4 from '../content/stage-4.json';
import s5 from '../content/stage-5.json';

export interface GrammarPoint {
  expr: string;
  note: string;
  unit: number | null;
}

export interface Passage {
  id: number;
  stage: number;
  topic: string;
  title: string;
  sentences: string[];
  translations: string[];
  chunks: [number, number][];
  grammar: GrammarPoint[];
}

export const STAGES: Record<number, string> = {
  1: '시제 기초',
  2: '미래와 조동사',
  3: '가정·수동·화법',
  4: '동명사·부정사',
  5: '종합',
};

export const PASSAGES: Passage[] = ([...s1, ...s2, ...s3, ...s4, ...s5] as Passage[]).sort((a, b) => a.id - b.id);

export function getPassage(id: number): Passage | undefined {
  return PASSAGES.find(p => p.id === id);
}

export function wordCount(p: Passage): number {
  return p.sentences.join(' ').split(/\s+/).filter(Boolean).length;
}

/** 덩어리 번호(0부터)의 문장 인덱스 목록 */
export function chunkSentences(p: Passage, chunk: number): number[] {
  const [a, b] = p.chunks[chunk];
  return Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i);
}
