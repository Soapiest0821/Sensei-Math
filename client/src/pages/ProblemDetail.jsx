import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatRating } from '../api.js';
import { LoginButton, useAuth } from '../auth.jsx';
import StarRating from '../components/StarRating.jsx';
import Latex from '../components/Latex.jsx';
import Tags from '../components/Tags.jsx';

export default function ProblemDetail() {
  const { id } = useParams();
  const { user, refresh } = useAuth();
  const [problem, setProblem] = useState(null);
  const [error, setError] = useState('');
  const [showAnswer, setShowAnswer] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setShowAnswer(false);
    setProblem(null);
    api.get(id).then(setProblem).catch((e) => setError(e.message));
  }, [id, user?.id]);

  const toggleSolved = async () => {
    setSaving(true);
    try {
      const { solved } = await api.setSolved(problem.id, !problem.solved);
      setProblem((p) => ({ ...p, solved, solverCount: p.solverCount + (solved ? 1 : -1) }));
      refresh(); // 헤더의 레이팅 갱신
    } catch (e) {
      alert(e.message);
    } finally {
      setSaving(false);
    }
  };

  if (error) return <p className="error">{error}</p>;
  if (!problem) return <p className="empty">불러오는 중…</p>;

  const isAuthor = user && problem.author?.id === user.id;

  return (
    <article className="card detail">
      <Link to="/" className="back">← 목록으로</Link>
      <div className="problem-title-row problem-title-row-lg">
        <span className="problem-no">{problem.code}</span>
        {problem.title && <h1 className="problem-title">{problem.title}</h1>}
      </div>
      <div className="problem-head problem-head-lg">
        <Tags tags={problem.tags} linked />
        <StarRating value={problem.difficulty} size="1.2rem" />
      </div>

      <Latex className="problem-body problem-body-lg">{problem.body}</Latex>

      <div className="problem-meta">
        {problem.author && (
          <Link to={`/users/${problem.author.id}`}>출제 {problem.author.displayName}</Link>
        )}
        <span>{problem.solverCount}명 해결</span>
        <span>
          {new Date(problem.createdAt).toLocaleDateString('ko-KR')}
          {problem.updatedAt && ' (수정됨)'}
        </span>
      </div>

      <div className="solve-box">
        {user ? (
          <>
            <div>
              <strong>{problem.solved ? '푼 문제로 표시했어요.' : '이 문제를 풀었나요?'}</strong>
              <p className="muted small">직접 표시한 결과가 레이팅에 반영돼요. (현재 레이팅 {formatRating(user.rating)})</p>
            </div>
            <button
              className={`btn ${problem.solved ? 'btn-outline' : 'btn-primary'}`}
              onClick={toggleSolved}
              disabled={saving}
            >
              {problem.solved ? '못 푼 걸로 바꾸기' : '✓ 풀었어요'}
            </button>
          </>
        ) : (
          <>
            <span className="muted">로그인하면 푼 문제를 기록하고 레이팅을 올릴 수 있어요.</span>
            <LoginButton />
          </>
        )}
      </div>

      <div className="detail-actions">
        {problem.hasAnswer ? (
          <button className="btn btn-outline" onClick={() => setShowAnswer((v) => !v)}>
            {showAnswer ? '정답 숨기기' : '정답 보기'}
          </button>
        ) : (
          <span className="muted">등록된 정답이 없어요.</span>
        )}
        {isAuthor && <Link to={`/problems/${problem.id}/edit`} className="btn btn-outline">✎ 수정</Link>}
      </div>
      {showAnswer && (
        <div className="answer">
          <span className="answer-label">정답</span>
          <Latex>{problem.answer}</Latex>
        </div>
      )}
    </article>
  );
}
