// 학습 기록: 이 기기(localStorage)에만 저장한다.
import { useSyncExternalStore } from 'react';
import { PASSAGES } from '../data';

export type Scope = 'sentence' | 'chunk' | 'full';
export type InputMode = 'type' | 'voice';

export interface TestRecord {
  id: string;
  passageId: number;
  at: string; // ISO 시각
  scope: Scope;
  chunk?: number;
  input: InputMode;
  accuracy: number;
  score: number; // 힌트 감점 후
  hints: number;
  seconds: number;
  missedWords: string[];
  missedGrammar: string[]; // 틀린 문법 표현(expr)
}

export interface StudyDay {
  views: number;
  seconds: number;
}

export interface State {
  version: 1;
  tests: TestRecord[];
  memorized: Record<number, number[]>; // 문단별 "외웠어요" 체크한 덩어리 번호
  study: Record<number, Record<string, StudyDay>>; // 문단 → 날짜 → 학습량
  unlockedExtra: number[]; // 완료 전에 직접 연 문단
  completedAt: Record<number, string>; // 암기 완료 날짜
  reviewed: Record<number, string[]>; // 완료 후 복습 테스트 날짜
}

const KEY = 'weekly100.v1';

function empty(): State {
  return { version: 1, tests: [], memorized: {}, study: {}, unlockedExtra: [], completedAt: {}, reviewed: {} };
}

function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...empty(), ...JSON.parse(raw) };
  } catch {
    /* 손상된 데이터는 무시 */
  }
  return empty();
}

let state = load();
const listeners = new Set<() => void>();

function save(next: State) {
  state = next;
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach(l => l());
}

export function useStore(): State {
  return useSyncExternalStore(
    l => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

export function today(d = new Date()): string {
  const z = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}

export function daysBetween(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86400000);
}

/** 전체 문단 테스트 A등급(95+)을 서로 다른 날 2번 받으면 암기 완료 */
export function isCompletedBy(tests: TestRecord[], passageId: number): string | null {
  const days = new Set<string>();
  for (const t of [...tests].sort((a, b) => a.at.localeCompare(b.at))) {
    if (t.passageId === passageId && t.scope === 'full' && t.score >= 95) {
      days.add(today(new Date(t.at)));
      if (days.size >= 2) return today(new Date(t.at));
    }
  }
  return null;
}

export function addTest(rec: Omit<TestRecord, 'id' | 'at'>) {
  const full: TestRecord = { ...rec, id: crypto.randomUUID?.() ?? String(Date.now()), at: new Date().toISOString() };
  const next: State = { ...state, tests: [...state.tests, full] };
  const pid = rec.passageId;
  if (!next.completedAt[pid]) {
    const done = isCompletedBy(next.tests, pid);
    if (done) next.completedAt = { ...next.completedAt, [pid]: done };
  } else if (rec.scope === 'full') {
    const days = next.reviewed[pid] ?? [];
    next.reviewed = { ...next.reviewed, [pid]: [...days, today()] };
  }
  save(next);
  return full;
}

export function toggleMemorized(pid: number, chunk: number) {
  const cur = state.memorized[pid] ?? [];
  const nextList = cur.includes(chunk) ? cur.filter(c => c !== chunk) : [...cur, chunk];
  save({ ...state, memorized: { ...state.memorized, [pid]: nextList } });
}

export function logStudy(pid: number, seconds: number, view: boolean) {
  const d = today();
  const byDay = state.study[pid] ?? {};
  const cur = byDay[d] ?? { views: 0, seconds: 0 };
  save({
    ...state,
    study: { ...state.study, [pid]: { ...byDay, [d]: { views: cur.views + (view ? 1 : 0), seconds: cur.seconds + seconds } } },
  });
}

export function unlockNext(pid: number) {
  if (!state.unlockedExtra.includes(pid)) save({ ...state, unlockedExtra: [...state.unlockedExtra, pid] });
}

/** 1번은 항상 열림. n번은 n-1번이 완료됐거나 직접 열었으면 열림 */
export function isUnlocked(s: State, pid: number): boolean {
  return pid === 1 || !!s.completedAt[pid - 1] || s.unlockedExtra.includes(pid);
}

/** 지금 공부할 문단: 열려 있으면서 아직 완료 안 된 첫 문단 */
export function currentPassageId(s: State): number {
  const open = PASSAGES.filter(p => isUnlocked(s, p.id) && !s.completedAt[p.id]);
  return open.length ? open[0].id : PASSAGES[PASSAGES.length - 1].id;
}

/** 복습할 문단: 완료 후 7일, 30일이 지났는데 그 이후 전체 테스트를 안 본 문단 */
export function dueReviews(s: State): { passageId: number; label: string }[] {
  const t = today();
  const out: { passageId: number; label: string }[] = [];
  for (const [k, done] of Object.entries(s.completedAt)) {
    const pid = Number(k);
    const reviews = s.reviewed[pid] ?? [];
    const since = daysBetween(done, t);
    for (const [gap, label] of [[30, '1개월 복습'], [7, '1주 복습']] as const) {
      const dueDate = new Date(new Date(done).getTime() + gap * 86400000);
      const reviewedAfter = reviews.some(r => r >= today(dueDate));
      if (since >= gap && !reviewedAfter) {
        out.push({ passageId: pid, label });
        break;
      }
    }
  }
  return out;
}

export function bestAndLatest(s: State, pid: number) {
  const fulls = s.tests.filter(t => t.passageId === pid && t.scope === 'full');
  if (!fulls.length) return null;
  return { best: Math.max(...fulls.map(t => t.score)), latest: fulls[fulls.length - 1].score, count: fulls.length };
}

/** 자주 틀린 문법: 표현별 틀린 횟수 */
export function weakGrammar(s: State) {
  const count = new Map<string, { passageId: number; expr: string; misses: number }>();
  for (const t of s.tests) {
    for (const expr of t.missedGrammar) {
      const k = `${t.passageId}|${expr}`;
      const cur = count.get(k) ?? { passageId: t.passageId, expr, misses: 0 };
      cur.misses++;
      count.set(k, cur);
    }
  }
  return [...count.values()].sort((a, b) => b.misses - a.misses);
}

export function exportData(): string {
  return JSON.stringify(state, null, 2);
}

export function importData(json: string) {
  const parsed = JSON.parse(json);
  if (parsed?.version !== 1 || !Array.isArray(parsed.tests)) throw new Error('형식이 맞지 않습니다');
  save({ ...empty(), ...parsed });
}

export function resetAll() {
  save(empty());
}
