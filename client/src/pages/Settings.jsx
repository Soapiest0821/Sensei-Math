import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { LoginButton, useAuth } from '../auth.jsx';

const NICKNAME_MIN = 2;
const NICKNAME_MAX = 16;

export default function Settings() {
  const { user, loading, refresh } = useAuth();
  const [nickname, setNickname] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'error', text }

  useEffect(() => {
    if (user) setNickname(user.nickname);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <p className="empty">불러오는 중…</p>;
  if (!user) {
    return (
      <div className="card form center">
        <h1 className="title">설정</h1>
        <p className="muted">로그인이 필요해요.</p>
        <LoginButton />
      </div>
    );
  }

  const trimmed = nickname.replace(/\s+/g, ' ').trim();
  const length = [...trimmed].length;
  const unchanged = trimmed === user.nickname;
  const invalid = trimmed !== '' && (length < NICKNAME_MIN || length > NICKNAME_MAX);

  const saveNickname = async (value) => {
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api.updateMe({ nickname: value });
      setNickname(updated.nickname);
      await refresh();
      setMessage({
        type: 'ok',
        text: updated.nickname ? `닉네임을 "${updated.nickname}"(으)로 바꿨어요.` : '디스코드 이름으로 되돌렸어요.',
      });
    } catch (e) {
      setMessage({ type: 'error', text: e.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card form">
      <h1 className="title">설정</h1>

      <form
        className="field"
        onSubmit={(e) => {
          e.preventDefault();
          if (!unchanged && !invalid) saveNickname(trimmed);
        }}
      >
        <label className="label" htmlFor="nickname">닉네임</label>
        <div className="settings-row">
          <input
            id="nickname"
            className="input"
            value={nickname}
            maxLength={NICKNAME_MAX * 2}
            onChange={(e) => {
              setNickname(e.target.value);
              setMessage(null);
            }}
            placeholder={user.discordName}
          />
          <button type="submit" className="btn btn-primary" disabled={saving || unchanged || invalid}>
            {saving ? '저장 중…' : '저장'}
          </button>
        </div>
        <div className="settings-help">
          <span className={`small ${invalid ? 'error' : 'muted'}`}>
            {NICKNAME_MIN}~{NICKNAME_MAX}자 · 다른 유저와 겹칠 수 없어요 · 비워두면 디스코드 이름(<b>{user.discordName}</b>)을 써요
          </span>
          <span className={`small ${invalid ? 'error' : 'muted'}`}>{length}/{NICKNAME_MAX}</span>
        </div>
        {user.nickname && (
          <button type="button" className="btn-link" disabled={saving} onClick={() => saveNickname('')}>
            디스코드 이름으로 되돌리기
          </button>
        )}
        {message && <p className={message.type === 'ok' ? 'success' : 'error'}>{message.text}</p>}
      </form>
    </div>
  );
}
