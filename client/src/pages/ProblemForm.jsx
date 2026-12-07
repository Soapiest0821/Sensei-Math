import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, MAX_DIFFICULTY } from '../api.js';
import { LoginButton, useAuth } from '../auth.jsx';
import StarRating from '../components/StarRating.jsx';
import Latex from '../components/Latex.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';

const MAX_TAGS = 5;
const MAX_TITLE = 50;
const EXAMPLE = '$3^x - 2^x - 14x + 23 = 0$의 해를 구하여라.';

// /upload → 새 문제 올리기, /problems/:id/edit → 내 문제 수정 (+ 삭제)
export default function ProblemForm() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { user, loading, refresh } = useAuth();

  const [allTags, setAllTags] = useState([]);
  const [problemTitle, setProblemTitle] = useState('');
  const [tags, setTags] = useState([]);
  const [difficulty, setDifficulty] = useState('1.0');
  const [body, setBody] = useState('');
  const [answer, setAnswer] = useState('');
  const [original, setOriginal] = useState(null); // 수정 모드에서 불러온 문제
  const [loadError, setLoadError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api.tags().then(setAllTags).catch(() => {});
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    api
      .get(id)
      .then((p) => {
        setOriginal(p);
        setProblemTitle(p.title ?? '');
        setTags(p.tags);
        setDifficulty(p.difficulty.toFixed(1));
        setBody(p.body);
        setAnswer(p.answer ?? '');
      })
      .catch((e) => setLoadError(e.message));
  }, [id, isEdit]);

  const title = isEdit ? `${original?.code ?? ''} 수정` : '문제 올리기';

  if (loading || (isEdit && !original && !loadError)) return <p className="empty">불러오는 중…</p>;
  if (loadError) return <p className="error">{loadError}</p>;
  if (!user) {
    return (
      <div className="card form center">
        <h1 className="title">{title}</h1>
        <p className="muted">로그인이 필요해요.</p>
        <LoginButton />
      </div>
    );
  }
  if (isEdit && original.author?.id !== user.id) {
    return <p className="error">내가 올린 문제만 수정할 수 있어요.</p>;
  }

  const diffNum = Number(difficulty);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (tags.length === 0) return setError('태그를 하나 이상 선택해주세요.');
    if (!body.trim()) return setError('문제 내용을 입력해주세요.');
    if (difficulty === '' || !(diffNum >= 0 && diffNum <= MAX_DIFFICULTY)) {
      return setError(`난이도는 0.0 ~ ${MAX_DIFFICULTY}.0 사이여야 해요.`);
    }

    setSubmitting(true);
    setError('');
    try {
      const data = { title: problemTitle, tags, difficulty, body, answer };
      const saved = isEdit ? await api.update(id, data) : await api.create(data);
      if (isEdit) refresh(); // 난이도가 바뀌면 레이팅도 바뀜
      navigate(`/problems/${saved.id}`);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await api.remove(id);
      refresh();
      navigate('/', { replace: true });
    } catch (err) {
      setDeleting(false);
      setConfirmDelete(false);
      setError(err.message);
    }
  };

  return (
    <>
      <form className="card form" onSubmit={handleSubmit}>
        {isEdit && <Link to={`/problems/${id}`} className="back">← 문제로 돌아가기</Link>}
        <h1 className="title">{title}</h1>

        <label className="field">
          <span className="label">제목 <span className="muted small">(선택)</span></span>
          <div className="settings-row">
            <input
              className="input"
              value={problemTitle}
              maxLength={MAX_TITLE}
              onChange={(e) => setProblemTitle(e.target.value)}
              placeholder="예: 지수함수와 일차함수"
            />
          </div>
          <span className="muted small counter">{[...problemTitle].length}/{MAX_TITLE}</span>
        </label>

        <div className="field">
          <span className="label">태그 <span className="muted small">(여러 개 선택 가능 · 최대 {MAX_TAGS}개)</span></span>
          <div className="chips">
            {allTags.map((t) => {
              const on = tags.includes(t);
              return (
                <button
                  type="button"
                  key={t}
                  className={`chip ${on ? 'active' : ''}`}
                  disabled={!on && tags.length >= MAX_TAGS}
                  onClick={() => setTags((prev) => (on ? prev.filter((x) => x !== t) : [...prev, t]))}
                >
                  #{t}
                </button>
              );
            })}
          </div>
        </div>

        <div className="field">
          <span className="label">난이도 <span className="muted small">(0.0 ~ {MAX_DIFFICULTY}.0)</span></span>
          <div className="difficulty-row">
            <input
              type="range"
              min="0"
              max={MAX_DIFFICULTY}
              step="0.1"
              value={Number.isFinite(diffNum) ? diffNum : 0}
              onChange={(e) => setDifficulty(Number(e.target.value).toFixed(1))}
              className="range"
            />
            <input
              type="number"
              min="0"
              max={MAX_DIFFICULTY}
              step="0.1"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="input input-num"
            />
          </div>
          <StarRating value={diffNum} size="1.4rem" />
        </div>

        <div className="field">
          <span className="label">문제 (LaTeX)</span>
          <textarea
            className="input mono"
            rows="6"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={EXAMPLE}
          />
          <span className="muted small">
            인라인 수식 <code>$...$</code>, 블록 수식 <code>$$...$$</code> · 달러 기호 자체는 <code>\$</code>
          </span>
          <div className="preview">
            <span className="preview-label">미리보기</span>
            <Latex className="problem-body problem-body-lg">{body || EXAMPLE}</Latex>
          </div>
        </div>

        <div className="field">
          <span className="label">정답 <span className="muted small">(선택 · LaTeX 가능 · 상세 페이지에서 가려져 보여요)</span></span>
          <input className="input mono" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="예: $x = 3$" />
          {answer && (
            <div className="preview">
              <Latex>{answer}</Latex>
            </div>
          )}
        </div>

        {error && <p className="error">{error}</p>}

        <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
          {submitting ? '저장 중…' : isEdit ? '수정 완료' : '올리기'}
        </button>

        {isEdit && (
          <div className="danger-zone">
            <div>
              <strong>문제 삭제</strong>
              <p className="muted small">삭제하면 되돌릴 수 없어요.</p>
            </div>
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              삭제
            </button>
          </div>
        )}
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title={`${original.code}${original.title ? ` "${original.title}"` : ''} 문제를 삭제할까요?`}
          confirmLabel={deleting ? '삭제 중…' : '삭제'}
          busy={deleting}
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        >
          <p>삭제한 문제는 <strong>복구할 수 없어요.</strong></p>
          {original.solverCount > 0 && (
            <p>
              이 문제를 푼 <strong>{original.solverCount}명</strong>의 풀이 기록도 함께 지워지고, 그 유저들의 레이팅이
              내려갈 수 있어요.
            </p>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
