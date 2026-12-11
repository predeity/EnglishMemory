import { go } from '../App';
import { PASSAGES, getPassage } from '../data';
import { letter } from '../lib/grade';
import { bestAndLatest, exportData, importData, resetAll, useStore, weakGrammar } from '../lib/store';

const SCOPE = { sentence: '문장', chunk: '덩어리', full: '전체' } as const;

export default function History() {
  const s = useStore();
  const tests = [...s.tests].reverse();
  const weak = weakGrammar(s).slice(0, 10);
  const touched = PASSAGES.filter(p => bestAndLatest(s, p.id));
  const totalMin = Math.round(
    Object.values(s.study).reduce((a, days) => a + Object.values(days).reduce((b, d) => b + d.seconds, 0), 0) / 60,
  );

  const download = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `weekly100-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const upload = (f: File | undefined) => {
    if (!f) return;
    f.text().then(t => {
      try {
        if (confirm('지금 기록을 백업 파일 내용으로 바꿀까요?')) importData(t);
      } catch (e) {
        alert(`불러오지 못했습니다: ${(e as Error).message}`);
      }
    });
  };

  return (
    <div className="page">
      <header className="topbar">
        <button className="link" onClick={() => go({ name: 'home' })}>
          ← 홈
        </button>
      </header>
      <h1>기록</h1>
      <div className="stats">
        <div>
          <b>{Object.keys(s.completedAt).length}</b>
          <span>완료 문단</span>
        </div>
        <div>
          <b>{s.tests.length}</b>
          <span>테스트</span>
        </div>
        <div>
          <b>{totalMin}</b>
          <span>암기 시간(분)</span>
        </div>
      </div>

      {touched.length > 0 && (
        <section className="card">
          <h2>문단별 점수 (전체 테스트)</h2>
          {touched.map(p => {
            const b = bestAndLatest(s, p.id)!;
            return (
              <button key={p.id} className="list-item" onClick={() => go({ name: 'study', id: p.id })}>
                <span>
                  #{p.id} {p.title}
                  {s.completedAt[p.id] && <span className="chip ok">완료</span>}
                </span>
                <span className="small">
                  최고 <b>{b.best}</b>({letter(b.best)}) · 최근 {b.latest}
                </span>
              </button>
            );
          })}
        </section>
      )}

      {weak.length > 0 && (
        <section className="card">
          <h2>약점 문법</h2>
          {weak.map(w => {
            const p = getPassage(w.passageId);
            const g = p?.grammar.find(x => x.expr === w.expr);
            return (
              <div key={`${w.passageId}${w.expr}`} className="gram-row">
                <span className="en">{w.expr}</span>
                <span className="muted small">
                  {g?.note} · #{w.passageId} · {w.misses}번 틀림
                </span>
              </div>
            );
          })}
        </section>
      )}

      <section className="card">
        <h2>테스트 기록</h2>
        {tests.length === 0 && <p className="muted">아직 테스트 기록이 없습니다.</p>}
        {tests.slice(0, 100).map(t => {
          const p = getPassage(t.passageId);
          return (
            <div key={t.id} className="log-row">
              <span className={`badge grade-${letter(t.score)}`}>{letter(t.score)}</span>
              <span className="grow">
                #{t.passageId} {p?.title}
                <span className="muted small">
                  {' '}
                  · {SCOPE[t.scope]}
                  {t.chunk !== undefined ? ` ${t.chunk + 1}` : ''} · {t.input === 'voice' ? '말하기' : '타이핑'}
                </span>
              </span>
              <span className="small">
                {t.score}점 · {Math.floor(t.seconds / 60)}:{String(t.seconds % 60).padStart(2, '0')}
                <br />
                <span className="muted">{new Date(t.at).toLocaleDateString('ko-KR')}</span>
              </span>
            </div>
          );
        })}
      </section>

      <section className="card">
        <h2>백업</h2>
        <p className="muted small">기록은 이 기기에만 저장됩니다. 폰을 바꾸거나 브라우저 데이터를 지우기 전에 백업 파일을 저장하세요.</p>
        <div className="row">
          <button className="btn" onClick={download}>
            백업 저장
          </button>
          <label className="btn">
            백업 불러오기
            <input type="file" accept="application/json" hidden onChange={e => upload(e.target.files?.[0])} />
          </label>
        </div>
        <button
          className="link small danger"
          onClick={() => confirm('모든 기록을 지울까요? 되돌릴 수 없습니다.') && resetAll()}
        >
          기록 모두 지우기
        </button>
      </section>
    </div>
  );
}
