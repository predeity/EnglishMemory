import { useEffect, useMemo, useRef, useState } from 'react';
import { go } from '../App';
import { getPassage, type Passage } from '../data';
import { GRADE_TEXT, finalScore, grade, hintFor, letter, splitWords, type GradeResult } from '../lib/grade';
import { addTest, type InputMode, type Scope } from '../lib/store';
import { canListen, listen, type Listener } from '../lib/speech';
import { NotFound } from './Study';

interface Setup {
  scope: Scope;
  chunk: number;
  input: InputMode;
}

export default function Test({ id }: { id: number }) {
  const p = getPassage(id);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [round, setRound] = useState(0);
  if (!p) return <NotFound />;
  if (!setup) return <SetupScreen p={p} onStart={setSetup} />;
  return (
    <Runner
      key={round}
      p={p}
      setup={setup}
      onRetry={() => setRound(r => r + 1)}
      onChange={() => setSetup(null)}
    />
  );
}

function SetupScreen({ p, onStart }: { p: Passage; onStart: (s: Setup) => void }) {
  const [scope, setScope] = useState<Scope>('full');
  const [chunk, setChunk] = useState(0);
  const online = navigator.onLine;
  const voiceOk = canListen && online;
  const [input, setInput] = useState<InputMode>('type');

  return (
    <div className="page">
      <header className="topbar">
        <button className="link" onClick={() => go({ name: 'study', id: p.id })}>
          ← 외우기
        </button>
      </header>
      <div className="eyebrow">#{p.id} 테스트</div>
      <h1 className="title-en">{p.title}</h1>

      <section className="card">
        <h2>범위</h2>
        <div className="options">
          {(
            [
              ['sentence', '문장 단위', '한 문장씩 보고 바로 채점'],
              ['chunk', '덩어리 단위', '덩어리 하나를 이어서 재현'],
              ['full', '전체 문단', '주의 최종 테스트 · 시간 측정'],
            ] as const
          ).map(([v, t, d]) => (
            <label key={v} className={`option ${scope === v ? 'on' : ''}`}>
              <input type="radio" name="scope" checked={scope === v} onChange={() => setScope(v)} />
              <b>{t}</b>
              <span className="muted small">{d}</span>
            </label>
          ))}
        </div>
        {scope === 'chunk' && (
          <div className="seg" style={{ marginTop: 12 }}>
            {p.chunks.map((_, i) => (
              <button key={i} className={chunk === i ? 'on' : ''} onClick={() => setChunk(i)}>
                덩어리 {i + 1}
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <h2>입력 방식</h2>
        <div className="seg">
          <button className={input === 'type' ? 'on' : ''} onClick={() => setInput('type')}>
            ⌨ 타이핑
          </button>
          <button className={input === 'voice' ? 'on' : ''} disabled={!voiceOk} onClick={() => setInput('voice')}>
            🎤 말하기
          </button>
        </div>
        {!voiceOk && (
          <p className="muted small">
            {!canListen ? '이 브라우저는 음성 인식을 지원하지 않습니다 (Chrome·Safari·Edge에서 가능).' : '오프라인에서는 말하기를 쓸 수 없습니다.'}
          </p>
        )}
      </section>

      <button className="btn primary wide" onClick={() => onStart({ scope, chunk, input })}>
        시작
      </button>
    </div>
  );
}

interface Part {
  sentences: number[]; // 이 입력 칸이 다루는 문장 인덱스
}

function partsFor(p: Passage, s: Setup): Part[] {
  const all = p.sentences.map((_, i) => i);
  if (s.scope === 'sentence') return all.map(i => ({ sentences: [i] }));
  if (s.scope === 'chunk') {
    const [a, b] = p.chunks[s.chunk];
    return [{ sentences: all.slice(a - 1, b) }];
  }
  return [{ sentences: all }];
}

interface PartResult {
  part: Part;
  answer: string;
  result: GradeResult;
  gaveUp: boolean;
}

function Runner({ p, setup, onRetry, onChange }: { p: Passage; setup: Setup; onRetry: () => void; onChange: () => void }) {
  const parts = useMemo(() => partsFor(p, setup), [p, setup]);
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState('');
  const [hints, setHints] = useState(0);
  const [hint, setHint] = useState<string | null>(null);
  const [results, setResults] = useState<PartResult[]>([]);
  const [shown, setShown] = useState<PartResult | null>(null); // 문장 단위: 방금 채점한 결과
  const [done, setDone] = useState(false);
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const listener = useRef<Listener | null>(null);
  const started = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const part = parts[idx];
  const original = part.sentences.map(i => p.sentences[i]).join(' ');

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [done]);

  useEffect(() => () => listener.current?.stop(), []);
  useEffect(() => {
    if (setup.input === 'type' && !shown) inputRef.current?.focus();
  }, [idx, shown, setup.input]);

  const stopMic = () => {
    listener.current?.stop();
    listener.current = null;
    setListening(false);
  };

  const toggleMic = () => {
    if (listening) return stopMic();
    setMicError(null);
    const base = answer ? answer + ' ' : '';
    listener.current = listen(
      t => setAnswer(base + t),
      err => {
        setListening(false);
        if (err && err !== 'no-speech' && err !== 'aborted') setMicError(err);
      },
    );
    setListening(true);
  };

  const submit = (gaveUp = false) => {
    stopMic();
    const ans = gaveUp ? '' : answer;
    const r: PartResult = { part, answer: ans, result: grade(original, ans), gaveUp };
    const all = [...results, r];
    setResults(all);
    setHint(null);
    if (setup.scope === 'sentence') {
      setShown(r);
    } else {
      finish(all);
    }
  };

  const next = () => {
    setShown(null);
    setAnswer('');
    if (idx + 1 < parts.length) setIdx(idx + 1);
    else finish(results);
  };

  const [summary, setSummary] = useState<ReturnType<typeof summarize> | null>(null);
  const finish = (all: PartResult[]) => {
    const seconds = Math.round((Date.now() - started.current) / 1000);
    const sum = summarize(p, all, hints);
    setSummary(sum);
    setDone(true);
    addTest({
      passageId: p.id,
      scope: setup.scope,
      chunk: setup.scope === 'chunk' ? setup.chunk : undefined,
      input: setup.input,
      accuracy: sum.accuracy,
      score: sum.score,
      hints,
      seconds,
      missedWords: sum.missedWords,
      missedGrammar: sum.missedGrammar,
    });
    setElapsed(seconds);
  };

  const useHint = () => {
    const h = hintFor(original, answer);
    if (!h) return;
    setHints(n => n + 1);
    setHint(h);
  };

  if (done && summary) {
    return <ResultScreen p={p} setup={setup} results={results} summary={summary} seconds={elapsed} hints={hints} onRetry={onRetry} onChange={onChange} />;
  }

  return (
    <div className="page">
      <header className="topbar">
        <button className="link" onClick={onChange}>
          ← 설정
        </button>
        <span className="timer">
          {fmt(elapsed)}
          {setup.scope === 'full' && <span className="muted"> / 1:00</span>}
        </span>
      </header>
      {parts.length > 1 && (
        <div className="progress-line">
          <div className="progress-fill" style={{ width: `${((idx + (shown ? 1 : 0)) / parts.length) * 100}%` }} />
        </div>
      )}
      <div className="eyebrow">
        {p.title} · {setup.scope === 'sentence' ? `문장 ${idx + 1}/${parts.length}` : setup.scope === 'chunk' ? `덩어리 ${setup.chunk + 1}` : '전체 문단'}
      </div>

      <section className="card prompt">
        {part.sentences.map(i => (
          <p key={i} className="ko big">
            {p.translations[i]}
          </p>
        ))}
      </section>

      {shown ? (
        <section className="card">
          <Diff p={p} r={shown} />
          <p className="muted small">정확도 {shown.result.accuracy}%</p>
          <button className="btn primary wide" onClick={next} autoFocus>
            {idx + 1 < parts.length ? '다음 문장' : '결과 보기'}
          </button>
        </section>
      ) : (
        <>
          <textarea
            ref={inputRef}
            className="answer"
            value={answer}
            onChange={e => setAnswer(e.target.value)}
            placeholder={setup.input === 'voice' ? '🎤 버튼을 누르고 영어로 말하세요. 인식된 문장은 고칠 수 있습니다.' : '영어로 입력하세요'}
            rows={setup.scope === 'sentence' ? 3 : 8}
            autoCapitalize="sentences"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey && setup.scope === 'sentence') {
                e.preventDefault();
                submit();
              }
            }}
          />
          {micError && <p className="error small">{micError}</p>}
          {hint && (
            <p className="hint">
              다음 단어: <b>{hint}</b>
            </p>
          )}
          <div className="row">
            {setup.input === 'voice' && (
              <button className={`btn mic ${listening ? 'live' : ''}`} onClick={toggleMic}>
                {listening ? '■ 멈춤' : '🎤 말하기'}
              </button>
            )}
            <button className="btn" onClick={useHint}>
              힌트 <span className="muted small">(-2점)</span>
            </button>
            {setup.scope === 'sentence' && (
              <button className="btn" onClick={() => submit(true)}>
                포기
              </button>
            )}
            <button className="btn primary grow" onClick={() => submit()} disabled={!answer.trim() && setup.scope !== 'sentence'}>
              채점
            </button>
          </div>
          {hints > 0 && <p className="muted small">힌트 {hints}번 사용</p>}
        </>
      )}
    </div>
  );
}

function summarize(p: Passage, all: PartResult[], hints: number) {
  let correct = 0;
  let denom = 0;
  const missedWords: string[] = [];
  const missedGrammar = new Set<string>();
  for (const r of all) {
    correct += r.result.correct;
    denom += r.result.total + r.result.extras.length;
    // 문장별로 단어 위치를 나눠 문법 표현이 틀렸는지 확인
    let offset = 0;
    for (const si of r.part.sentences) {
      const sen = p.sentences[si];
      const n = splitWords(sen).length;
      const ws = r.result.words.slice(offset, offset + n);
      ws.forEach(w => w.status !== 'ok' && missedWords.push(w.text.replace(/[.,!?]+$/, '')));
      for (const g of p.grammar) {
        const at = sen.indexOf(g.expr);
        if (at < 0) continue;
        const startWord = splitWords(sen.slice(0, at)).length - (/\S$/.test(sen.slice(0, at)) ? 1 : 0);
        const count = splitWords(g.expr).length;
        if (ws.slice(startWord, startWord + count).some(w => w.status !== 'ok')) missedGrammar.add(g.expr);
      }
      offset += n;
    }
  }
  const accuracy = denom === 0 ? 100 : Math.round((correct / denom) * 1000) / 10;
  const score = finalScore(accuracy, hints);
  return { accuracy, score, missedWords, missedGrammar: [...missedGrammar] };
}

function ResultScreen({
  p,
  setup,
  results,
  summary,
  seconds,
  hints,
  onRetry,
  onChange,
}: {
  p: Passage;
  setup: Setup;
  results: PartResult[];
  summary: ReturnType<typeof summarize>;
  seconds: number;
  hints: number;
  onRetry: () => void;
  onChange: () => void;
}) {
  const g = letter(summary.score);
  const grammar = p.grammar.filter(x => summary.missedGrammar.includes(x.expr));
  return (
    <div className="page">
      <header className="topbar">
        <button className="link" onClick={() => go({ name: 'home' })}>
          ← 홈
        </button>
      </header>
      <section className={`card result grade-${g}`}>
        <div className="grade-letter">{g}</div>
        <div>
          <div className="score">{summary.score}점</div>
          <div className="muted">{GRADE_TEXT[g]}</div>
          <div className="muted small">
            정확도 {summary.accuracy}%{hints > 0 && ` · 힌트 ${hints}번 (-${hints * 2})`} · {fmt(seconds)}
            {setup.scope === 'full' && summary.score >= 95 && (seconds <= 60 ? ' · 1분 안에 성공' : ' · 1분 초과')}
          </div>
        </div>
      </section>

      <section className="card">
        <h2>비교</h2>
        <p className="legend small">
          <span className="w-missing">빠진 단어</span> <span className="w-wrong">틀린 단어</span> <span className="w-extra">추가한 단어</span>
        </p>
        {results.map((r, i) => (
          <Diff key={i} p={p} r={r} />
        ))}
      </section>

      {grammar.length > 0 && (
        <section className="card">
          <h2>틀린 문법 포인트</h2>
          {grammar.map(x => (
            <div key={x.expr} className="gram-row">
              <span className="en">{x.expr}</span>
              <span className="muted small">
                {x.note}
                {x.unit ? ` · Unit ${x.unit}` : ''}
              </span>
            </div>
          ))}
        </section>
      )}

      <div className="col">
        {g === 'D' ? (
          <button className="btn primary wide" onClick={() => go({ name: 'study', id: p.id })}>
            다시 외우기
          </button>
        ) : (
          <button className="btn primary wide" onClick={onRetry}>
            다시 테스트
          </button>
        )}
        <div className="row">
          <button className="btn grow" onClick={g === 'D' ? onRetry : () => go({ name: 'study', id: p.id })}>
            {g === 'D' ? '다시 테스트' : '외우기'}
          </button>
          <button className="btn grow" onClick={onChange}>
            범위 바꾸기
          </button>
        </div>
      </div>
    </div>
  );
}

function Diff({ p, r }: { p: Passage; r: PartResult }) {
  // 원문 단어를 문장별로 나눠서 보여 주고, 추가한 단어는 그 자리에 끼워 넣는다
  let offset = 0;
  return (
    <div className="diff">
      {r.gaveUp && <p className="muted small">포기한 문장 · 정답:</p>}
      {r.part.sentences.map(si => {
        const n = splitWords(p.sentences[si]).length;
        const start = offset;
        offset += n;
        const ws = r.result.words.slice(start, start + n);
        return (
          <p key={si} className="en">
            {r.result.extras
              .filter(e => e.afterIndex === -1 && start === 0)
              .map((e, k) => (
                <span key={`x${k}`} className="w-extra">
                  {e.text}{' '}
                </span>
              ))}
            {ws.map((w, k) => (
              <span key={k}>
                <span className={`w-${w.status}`} title={w.typed ? `입력: ${w.typed}` : undefined}>
                  {w.text}
                </span>
                {w.typed && <span className="typed">{w.typed}</span>}{' '}
                {r.result.extras
                  .filter(e => e.afterIndex === start + k)
                  .map((e, j) => (
                    <span key={`e${j}`} className="w-extra">
                      {e.text}{' '}
                    </span>
                  ))}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function fmt(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
