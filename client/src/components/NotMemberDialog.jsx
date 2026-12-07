import { useEffect } from 'react';

// 디스코드 서버에 가입하지 않은 사람이 로그인하려 할 때 띄우는 안내 창
export default function NotMemberDialog({ onClose }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card" role="alertdialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="modal-icon" aria-hidden="true">!</div>
        <h2 className="subtitle">로그인할 수 없어요</h2>
        <div className="modal-body">
          <p>Sensei 디스코드 서버에 가입한 사람만 이용할 수 있어요.</p>
          <p>
            <strong>@4rp2</strong>에게 문의해주세요.
          </p>
        </div>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={onClose} autoFocus>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
