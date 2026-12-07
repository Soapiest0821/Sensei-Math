import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import ProblemCard from '../components/ProblemCard.jsx';

const SORTS = [
  ['newest', '최신순'],
  ['oldest', '오래된순'],
  ['easy', '쉬운순'],
  ['hard', '어려운순'],
];

export default function ProblemList() {
  const [params, setParams] = useSearchParams();
  const author = params.get('author') ?? '';
  const tag = params.get('tag') ?? '';
  const q = params.get('q') ?? '';
  const sort = params.get('sort') ?? 'newest';

  const { user } = useAuth();
  const [authors, setAuthors] = useState([]);
  const [tags, setTags] = useState([]);
  const [problems, setProblems] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState(q); // 입력 중인 검색어 (URL에는 잠깐 멈췄을 때 반영)

  // 뒤로가기 등으로 URL의 검색어가 바뀐 경우에만 입력칸에 반영 (타이핑 중 공백이 지워지지 않게)
  useEffect(() => {
    setSearch((s) => (s.trim() === q ? s : q));
  }, [q]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (search.trim() !== q) update('q', search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    api.authors().then(setAuthors).catch(() => {});
    api.tags().then(setTags).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setError('');
    api
      .list({ author, tag, q, sort })
      .then((data) => alive && setProblems(data))
      .catch((e) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [author, tag, q, sort, user?.id]);

  const update = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const total = authors.reduce((s, a) => s + a.problemCount, 0);

  return (
    <section>
      <div className="author-bar">
        <button className={`author-chip ${!author ? 'active' : ''}`} onClick={() => update('author', '')}>
          <span className="author-all">∑</span>
          <span>전체</span>
          <span className="count">{total}</span>
        </button>
        {authors.map((a) => (
          <button
            key={a.id}
            className={`author-chip ${author === a.id ? 'active' : ''}`}
            onClick={() => update('author', a.id)}
          >
            <img src={a.avatar} alt="" className="avatar avatar-sm" />
            <span>{a.displayName}</span>
            <span className="count">{a.problemCount}</span>
          </button>
        ))}
      </div>

      <div className="toolbar">
        <div className="search">
          <span className="search-icon" aria-hidden="true">⌕</span>
          <input
            type="search"
            className="input search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="제목·본문 검색"
            aria-label="제목·본문 검색"
          />
        </div>
        <select className="input select-sm" value={tag} onChange={(e) => update('tag', e.target.value)}>
          <option value="">모든 태그</option>
          {tags.map((t) => (
            <option key={t} value={t}>#{t}</option>
          ))}
        </select>
        <select className="input select-sm" value={sort} onChange={(e) => update('sort', e.target.value)}>
          {SORTS.map(([v, label]) => (
            <option key={v} value={v}>{label}</option>
          ))}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {problems === null && !error && <p className="empty">불러오는 중…</p>}
      {problems?.length === 0 && (
        <p className="empty">{q ? `"${q}"이(가) 들어간 문제가 없어요.` : author || tag ? '조건에 맞는 문제가 없어요.' : '아직 올라온 문제가 없어요. 첫 문제를 올려보세요!'}</p>
      )}

      <div className="problem-list">
        {problems?.map((p) => <ProblemCard key={p.id} problem={p} />)}
      </div>
    </section>
  );
}
