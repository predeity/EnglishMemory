import { useEffect, useMemo, useRef, useState } from 'react';
import { go } from '../App';
import { STAGES, getPassage, type GrammarPoint, type Passage } from '../data';
import { logStudy, toggleMemorized, useStore, today } from '../lib/store';
import { canSpeak, getVoice, setVoice, speak, stopSpeaking, type VoiceKey } from '../lib/speech';

type Level = 1 | 2 | 3 | 4;
const LEVELS: { v: Level; label: string }[] = [
  { v: 1, label: '전체' },
  { v: 2, label: '빈칸' },
  { v: 3, label: '첫 글자' },
  { v: 4, label: '한글만' },
];

interface Word {
  text: string;
  start: number;
  end: number;
  grammar?: GrammarPoint;
}

function words(sentence: string, grammar: GrammarPoint[]): Word[] {
  const out: Word[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  for (const g of grammar) {
    const at = sentence.indexOf(g.expr);
    if (at < 0) continue;
    for (const w of out) if (w.start < at + g.expr.length && w.end > at && !w.grammar) w.grammar = g;
  }
  return out;
}

// 단어마다 고정된 의사 난수 (같은 seed면 같은 빈칸)
function rand(...n: number[]): number {
  let h = 2166136261;
  for (const x of n) h = Math.imul(h ^ x, 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function firstLetter(w: string): string {
  const m = w.match(/^([^A-Za-z0-9]*)([A-Za-z0-9])([A-Za-z0-9'’]*)(.*)$/);
  if (!m) return w;
  return m[1] + m[2] + m[3].replace(/[A-Za-z0-9]/g, '_') + m[4];
}

export default function Study({ id }: { id: number }) {
  const p = getPassage(id);
  if (!p) return <NotFound />;
  return <StudyInner p={p} />;
}

function StudyInner({ p }: { p: Passage }) {
  const s = useStore();
  const [level, setLevel] = useState<Level>(1);
  const [showKo, setShowKo] = useState(false);
  const [showGrammar, setShowGrammar] = useState(true);
  const [chunk, setChunk] = useState<number | 'all'>('all');
  const [rate, setRate] = useState(1);
  const [voice, setVoiceState] = useState<VoiceKey>(getVoice);
  const [seed, setSeed] = useState(1);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [note, setNote] = useState<GrammarPoint | null>(null);
  const [playing, setPlaying] = useState<number | null>(null);
  const memo = s.memorized[p.id] ?? [];
  const todayStudy = s.study[p.id]?.[today()];

  const parsed = useMemo(() => p.sentences.map(sen => words(sen, p.grammar)), [p]);

  // 학습 시간 기록: 화면이 보이는 동안 15초마다 저장
  const acc = useRef(0);
  useEffect(() => {
    logStudy(p.id, 0, true);
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') acc.current += 1;
      if (acc.current >= 15) {
        logStudy(p.id, acc.current, false);
        acc.current = 0;
      }
    }, 1000);
    return () => {
      clearInterval(t);
      if (acc.current) logStudy(p.id, acc.current, false);
      acc.current = 0;
      stopSpeaking();
    };
  }, [p.id]);

  const toggleReveal = (key: string) =>
    setRevealed(prev => {
      const n = new Set(prev);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });

  const changeLevel = (v: Level) => {
    setLevel(v);
    setRevealed(new Set());
  };

  const visibleChunks = chunk === 'all' ? p.chunks.map((_, i) => i) : [chunk];
  const visibleSentences = visibleChunks.flatMap(c => {
    const [a, b] = p.chunks[c];
    return Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i);
  });

  const playAll = () => {
    if (playing !== null) {
      stopSpeaking();
      setPlaying(null);
      return;
    }
    speak(
      visibleSentences.map(i => ({ passageId: p.id, index: i, text: p.sentences[i] })),
      rate,
      () => setPlaying(null),
      k => setPlaying(visibleSentences[k]),
    );
  };

  const playOne = (i: number) => speak([{ passageId: p.id, index: i, text: p.sentences[i] }], rate, () => setPlaying(null), () => setPlaying(i));

  return (
    <div className="page">
      <header className="topbar">
        <button className="link" onClick={() => go({ name: 'home' })}>
          ← 홈
        </button>
        <button className="btn small primary" onClick={() => go({ name: 'test', id: p.id })}>
          테스트 →
        </button>
      </header>

      <div className="eyebrow">
        #{p.id} · {STAGES[p.stage]} · {p.topic}
      </div>
      <h1 className="title-en">{p.title}</h1>
      {todayStudy && (
        <p className="muted small">
          오늘 {todayStudy.views}번 봄 · {Math.round(todayStudy.seconds / 60)}분
        </p>
      )}

      <div className="toolbar">
        <div className="seg" role="tablist" aria-label="가리기 단계">
          {LEVELS.map(l => (
            <button key={l.v} className={level === l.v ? 'on' : ''} onClick={() => changeLevel(l.v)}>
              {l.label}
            </button>
          ))}
        </div>
        <div className="seg" aria-label="덩어리">
          <button className={chunk === 'all' ? 'on' : ''} onClick={() => setChunk('all')}>
            전체
          </button>
          {p.chunks.map((_, i) => (
            <button key={i} className={chunk === i ? 'on' : ''} onClick={() => setChunk(i)}>
              {i + 1}
            </button>
          ))}
        </div>
        <div className="toggles">
          {level !== 4 && (
            <label>
              <input type="checkbox" checked={showKo} onChange={e => setShowKo(e.target.checked)} /> 한글
            </label>
          )}
          <label>
            <input type="checkbox" checked={showGrammar} onChange={e => setShowGrammar(e.target.checked)} /> 문법
          </label>
          {level === 2 && (
            <button className="link small" onClick={() => setSeed(x => x + 1)}>
              빈칸 바꾸기
            </button>
          )}
        </div>
        {canSpeak && (
          <div className="audio">
            <button className="btn small" onClick={playAll}>
              {playing !== null ? '■ 정지' : '▶ 듣기'}
            </button>
            <label className="small muted">
              속도
              <select value={rate} onChange={e => setRate(Number(e.target.value))}>
                <option value={0.75}>0.75×</option>
                <option value={0.9}>0.9×</option>
                <option value={1}>1×</option>
                <option value={1.1}>1.1×</option>
                <option value={1.25}>1.25×</option>
              </select>
            </label>
            <div className="seg voice" aria-label="목소리">
              {(
                [
                  ['f', '여자'],
                  ['m', '남자'],
                ] as const
              ).map(([v, label]) => (
                <button
                  key={v}
                  className={voice === v ? 'on' : ''}
                  onClick={() => {
                    stopSpeaking();
                    setPlaying(null);
                    setVoice(v);
                    setVoiceState(v);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {level >= 2 && level <= 3 && <p className="muted small">가려진 단어를 누르면 보입니다.</p>}
      {level === 4 && <p className="muted small">한글 문장을 누르면 영문이 보입니다.</p>}

      <article className="passage">
        {visibleChunks.map(c => {
          const [a, b] = p.chunks[c];
          const idx = Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i);
          return (
            <div key={c} className="chunk">
              <div className="chunk-head">
                <span className="chunk-label">덩어리 {c + 1}</span>
                <label className={`memo ${memo.includes(c) ? 'checked' : ''}`}>
                  <input type="checkbox" checked={memo.includes(c)} onChange={() => toggleMemorized(p.id, c)} />
                  외웠어요
                </label>
              </div>
              {idx.map(i => {
                const sKey = `s${i}`;
                const hiddenSentence = level === 4 && !revealed.has(sKey);
                return (
                  <div key={i} className={`sentence ${playing === i ? 'playing' : ''}`}>
                    {level === 4 && (
                      <p className="ko big" onClick={() => toggleReveal(sKey)}>
                        {p.translations[i]}
                      </p>
                    )}
                    {!hiddenSentence && (
                      <p className="en">
                        {parsed[i].map((w, wi) => {
                          const key = `${i}-${wi}`;
                          const blank = level === 2 && rand(p.id, i, wi, seed) < 0.3 && !revealed.has(key);
                          const initial = level === 3 && !revealed.has(key);
                          const gram = showGrammar && w.grammar;
                          const cls = [gram ? 'gram' : '', blank ? 'blank' : '', initial ? 'initial' : '']
                            .filter(Boolean)
                            .join(' ');
                          return (
                            <span key={wi}>
                              <span
                                className={cls}
                                onClick={() => {
                                  if (blank || initial || revealed.has(key)) toggleReveal(key);
                                  else if (gram && w.grammar) setNote(w.grammar);
                                }}
                              >
                                {blank ? w.text.replace(/[A-Za-z0-9'’]/g, ' ') : initial ? firstLetter(w.text) : w.text}
                              </span>{' '}
                            </span>
                          );
                        })}
                        {canSpeak && (
                          <button className="say" aria-label="이 문장 듣기" onClick={() => playOne(i)}>
                            🔈
                          </button>
                        )}
                      </p>
                    )}
                    {showKo && level !== 4 && <p className="ko">{p.translations[i]}</p>}
                  </div>
                );
              })}
            </div>
          );
        })}
      </article>

      {note && (
        <div className="sheet" onClick={() => setNote(null)}>
          <div className="sheet-body" onClick={e => e.stopPropagation()}>
            <div className="eyebrow">문법 포인트{note.unit ? ` · Unit ${note.unit}` : ''}</div>
            <p className="en">{note.expr}</p>
            <p>{note.note}</p>
            <button className="btn" onClick={() => setNote(null)}>
              닫기
            </button>
          </div>
        </div>
      )}

      <div className="bottom-cta">
        <button className="btn primary wide" onClick={() => go({ name: 'test', id: p.id })}>
          테스트 보기
        </button>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="page">
      <p>문단을 찾을 수 없습니다.</p>
      <button className="btn" onClick={() => go({ name: 'home' })}>
        홈으로
      </button>
    </div>
  );
}
