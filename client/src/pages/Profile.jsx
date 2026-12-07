import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, formatRating } from '../api.js';
import { LoginButton, useAuth } from '../auth.jsx';

const RATING_TOP_N = 20;

// 난이도 정수 표시. 소수 부분이 .6 이상이면 위첨자 + (예: 3.7 → 3⁺, 3.5 → 3)
function Level({ difficulty }) {
  const tenths = Math.round(difficulty * 10); // 부동소수점 오차 방지
  const plus = tenths % 10 >= 6;
  return (
    <span className="level">
      {Math.floor(tenths / 10)}
      {plus && <sup>+</sup>}
    </span>
  );
}

// /me (마이페이지) 와 /users/:id (다른 유저 프로필) 공용
export default function Profile({ mine = false }) {
  const params = useParams();
  const { user: me, loading } = useAuth();
  const userId = mine ? me?.id : params.id;

  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    if (!userId) return;
    setData(null);
    setError('');
    api.user(userId).then(setData).catch((e) => setError(e.message));
  }, [userId]);

  if (mine && loading) return <p className="empty">불러오는 중…</p>;
  if (mine && !me) {
    return (
      <div className="card form center">
        <h1 className="title">마이페이지</h1>
        <p className="muted">로그인하면 내 레이팅과 푼 문제를 볼 수 있어요.</p>
        <LoginButton />
      </div>
    );
  }
  if (!mine && me && params.id === me.id) return <Navigate to="/me" replace />;
  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="empty">불러오는 중…</p>;

  const { user, rating, rank, totalUsers, solvedCount, uploadedCount, breakdown } = data;

  return (
    <section className="profile">
      <div className="card profile-card">
        <img src={user.avatar} alt="" className="avatar avatar-lg" />
        <div className="profile-info">
          <h1 className="title">{user.displayName}</h1>
          <span className="muted small">@{user.username}</span>
        </div>
        <div className="profile-rating">
          <span className="muted small">레이팅</span>
          <span className="rating-big">{formatRating(rating)}</span>
        </div>
        <dl className="stats">
          <div><dt>순위</dt><dd>{rank ? `${rank} / ${totalUsers}` : '-'}</dd></div>
          <div><dt>푼 문제</dt><dd>{solvedCount}</dd></div>
          <div><dt>출제</dt><dd>{uploadedCount}</dd></div>
        </dl>
      </div>

      <div className="card section-card">
        <div className="section-head">
          <h2 className="subtitle">푼 문제</h2>
          {breakdown.length > 0 && (
            <button className="btn btn-outline btn-sm" onClick={() => setShowDetail((v) => !v)}>
              {showDetail ? '간단히 보기' : '상세보기'}
            </button>
          )}
        </div>

        {breakdown.length === 0 ? (
          <p className="empty">아직 푼 문제가 없어요.</p>
        ) : showDetail ? (
          <RatingDetail breakdown={breakdown} rating={rating} />
        ) : (
          <div className="solved-grid">
            {breakdown.map((p) => (
              <Link
                key={p.id}
                to={`/problems/${p.id}`}
                className={`solved-chip ${p.counted ? 'counted' : ''}`}
                aria-label={`${p.code} 문제, 난이도 ${p.difficulty.toFixed(1)}`}
              >
                <Level difficulty={p.difficulty} />
                <span className="tip" role="tooltip">
                  <strong>{p.code}</strong>
                  {p.title && <span className="tip-title">{p.title}</span>}
                  <span className="tip-row">난이도 상수 <b>{p.difficulty.toFixed(1)}</b></span>
                  <span className="tip-row">{p.tags.map((t) => `#${t}`).join(' ')}</span>
                  <span className="tip-row">{p.counted ? `레이팅 반영 +${p.contribution.toFixed(4)}` : '레이팅 미반영'}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function RatingDetail({ breakdown, rating }) {
  const navigate = useNavigate();
  const counted = breakdown.filter((p) => p.counted);
  const sum = counted.reduce((s, p) => s + p.difficulty, 0);
  return (
    <>
      <p className="muted small">
        상위 {RATING_TOP_N}개 합 {sum.toFixed(1)} ÷ 8 = <strong>{formatRating(rating)}</strong>
        {breakdown.length > RATING_TOP_N && ` · ${RATING_TOP_N}위 밖 ${breakdown.length - RATING_TOP_N}문제는 미반영`}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th className="num">#</th>
            <th>문제</th>
            <th>태그</th>
            <th className="num">난이도 상수</th>
            <th className="num">반영 점수</th>
            <th className="ratio-col">반영 비율</th>
          </tr>
        </thead>
        <tbody>
          {breakdown.map((p, i) => (
            <tr
              key={p.id}
              className={`clickable ${p.counted ? '' : 'not-counted'}`}
              onClick={() => navigate(`/problems/${p.id}`)}
            >
              <td className="num">{i + 1}</td>
              <td><Link to={`/problems/${p.id}`} className="link" onClick={(e) => e.stopPropagation()}>{p.code}</Link>
                {p.title && <span className="muted small row-title">{p.title}</span>}</td>
              <td className="small">{p.tags.join(', ')}</td>
              <td className="num">{p.difficulty.toFixed(1)}</td>
              <td className="num">{p.counted ? `+${p.contribution.toFixed(4)}` : '-'}</td>
              <td className="ratio-col">
                {p.counted ? (
                  <div className="ratio">
                    <div className="ratio-bar"><span style={{ width: `${p.ratio * 100}%` }} /></div>
                    <span className="ratio-text">{(p.ratio * 100).toFixed(1)}%</span>
                  </div>
                ) : (
                  <span className="muted small">미반영</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
