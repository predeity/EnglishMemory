import { go } from '../App';
import { PASSAGES, STAGES, getPassage, wordCount } from '../data';
import { bestAndLatest, currentPassageId, dueReviews, isUnlocked, unlockNext, useStore } from '../lib/store';
import { letter } from '../lib/grade';

export default function Home() {
  const s = useStore();
  const curId = currentPassageId(s);
  const cur = getPental(curId);
  const done = Object.keys(s.completedAt).length;
  const reviews = dueReviews(s);
  const stats = bestAndLatest(s, cur.id);
  const memo = s.memorized[cur.id] ?? [];
  const next = getPassage(cur.id + 1);

  return (
    <div className="page">
      <header className="topbar">
        <div className="brand">
          Weekly <b>100</b>
        </div>
        <button className="link" onClick={() => go({ name: 'history' })}>
          기록
        </button>
      </header>

      <div className="progress-line" aria-label={`50개 중 ${done}개 완료`}>
        <div className="progress-fill" style={{ width: `${(done / 50) * 100}%` }} />
      </div>
      <p className="muted small">
        50개 중 <b>{done}개</b> 암기 완료
      </p>

      <section className="card hero">
        <div className="eyebrow">
          이번 문단 · #{cur.id} · {STAGES[cur.stage]}
        </div>
        <h1 className="title-en">{cur.title}</h1>
        <div className="meta">
          <span className="chip">{cur.topic}</span>
          <span className="chip">{wordCount(cur)}단어</span>
          <span className="chip">
            덩어리 {memo.length}/{cur.chunks.length} 외움
          </span>
        </div>
        {stats && (
          <p className="muted small">
            전체 테스트 {stats.count}회 · 최고 {stats.best}점({letter(stats.best)}) · 최근 {stats.latest}점
          </p>
        )}
        <div className="row">
          <button className="btn primary" onClick={() => go({ name: 'study', id: cur.id })}>
            외우기
          </button>
          <button className="btn" onClick={() => go({ name: 'test', id: cur.id })}>
            테스트
          </button>
        </div>
        <p className="muted small">전체 문단 테스트에서 95점 이상을 서로 다른 날 2번 받으면 완료되고 다음 문단이 열립니다.</p>
        {next && !isUnlocked(s, next.id) && (
          <button
            className="link small"
            onClick={() => {
              if (confirm(`완료하지 않고 #${next.id} "${next.title}"을(를) 미리 열까요?`)) unlockNext(next.id);
            }}
          >
            다음 문단 미리 열기
          </button>
        )}
      </section>

      {reviews.length > 0 && (
        <section className="card">
          <h2>복습할 문단</h2>
          {reviews.map(r => {
            const p = getPental(r.passageId);
            return (
              <button key={r.passageId} className="list-item" onClick={() => go({ name: 'test', id: p.id })}>
                <span>
                  #{p.id} {p.title}
                </span>
                <span className="chip warn">{r.label}</span>
              </button>
            );
          })}
        </section>
      )}

      {[1, 2, 3, 4, 5].map(stage => (
        <section key={stage} className="stage">
          <h2>
            {stage}단계 · {STAGES[stage]}
          </h2>
          <div className="grid">
            {PASSAGES.filter(p => p.stage === stage).map(p => {
              const open = isUnlocked(s, p.id);
              const complete = !!s.completedAt[p.id];
              return (
                <button
                  key={p.id}
                  className={`tile ${complete ? 'done' : open ? 'open' : 'locked'} ${p.id === cur.id ? 'current' : ''}`}
                  disabled={!open}
                  onClick={() => go({ name: 'study', id: p.id })}
                  title={open ? p.title : '앞 문단을 완료하면 열립니다'}
                >
                  <span className="tile-num">{p.id}</span>
                  <span className="tile-title">{open ? p.title : '잠김'}</span>
                  {complete && <span className="tile-badge">완료</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

function getPental(id: number) {
  return getPassage(id) ?? PASSAGES[0];
}
