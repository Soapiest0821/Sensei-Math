import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatRating } from '../api.js';
import { useAuth } from '../auth.jsx';

const OPEN_DELAY = 600; // 이만큼 마우스를 올려두면 메뉴가 열린다 (ms)
const CLOSE_DELAY = 250; // 칩 → 메뉴로 마우스를 옮기는 동안 닫히지 않게

// 헤더의 프로필 칩. 오래 올려두면(터치는 길게 누르면) 로그아웃 메뉴가 뜬다.
export default function ProfileMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const openTimer = useRef(null);
  const closeTimer = useRef(null);
  const longPressed = useRef(false);
  const rootRef = useRef(null);

  const clearTimers = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
  };
  useEffect(() => clearTimers, []);

  // 메뉴 바깥을 누르면 닫기
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => !rootRef.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const onPointerEnter = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimers();
    if (!open) openTimer.current = setTimeout(() => setOpen(true), OPEN_DELAY);
  };
  const onPointerLeave = (e) => {
    if (e.pointerType !== 'mouse') return;
    clearTimers();
    closeTimer.current = setTimeout(() => setOpen(false), CLOSE_DELAY);
  };

  // 터치: 길게 누르기
  const onTouchStart = () => {
    longPressed.current = false;
    clearTimers();
    openTimer.current = setTimeout(() => {
      longPressed.current = true;
      setOpen(true);
    }, OPEN_DELAY);
  };
  const onTouchEnd = () => clearTimeout(openTimer.current);

  const handleLogout = async () => {
    setOpen(false);
    await logout();
    navigate('/');
  };

  return (
    <div className="profile-menu" ref={rootRef} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <Link
        to="/me"
        className="me-chip"
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
        onTouchMove={onTouchEnd}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => {
          // 길게 눌러서 메뉴를 연 경우엔 마이페이지로 이동하지 않음
          if (longPressed.current) {
            e.preventDefault();
            longPressed.current = false;
          }
          setOpen(false);
        }}
      >
        <img src={user.avatar} alt="" className="avatar avatar-sm" />
        <span className="me-name">{user.displayName}</span>
        <span className="me-rating">{formatRating(user.rating)}</span>
      </Link>

      {open && (
        <div className="profile-dropdown" role="menu">
          <div className="profile-dropdown-head">
            <strong>{user.displayName}</strong>
            <span className="muted small">@{user.username}</span>
          </div>
          <Link to="/settings" className="profile-dropdown-item" role="menuitem" onClick={() => setOpen(false)}>
            설정
          </Link>
          <button className="profile-dropdown-item danger" role="menuitem" onClick={handleLogout}>
            로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
