import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatRating } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function Ranking() {
  const { user } = useAuth();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.ranking().then(setRows).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!rows) return <p className="empty">불러오는 중…</p>;

  return (
    <section className="card table-card">
      <h1 className="title">레이팅 순위</h1>
      <p className="muted small">레이팅 = 푼 문제 난이도 상위 20개의 합 ÷ 8 (소수 셋째 자리부터 버림)</p>
      {rows.length === 0 ? (
        <p className="empty">아직 등록된 유저가 없어요.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th className="num">순위</th>
              <th>유저</th>
              <th className="num">레이팅</th>
              <th className="num">푼 문제</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user.id} className={user?.id === r.user.id ? 'is-me' : ''}>
                <td className={`num rank rank-${r.rank}`}>{r.rank}</td>
                <td>
                  <Link to={`/users/${r.user.id}`} className="user-cell">
                    <img src={r.user.avatar} alt="" className="avatar avatar-sm" />
                    {r.user.displayName}
                  </Link>
                </td>
                <td className="num rating-text">{formatRating(r.rating)}</td>
                <td className="num">{r.solvedCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
