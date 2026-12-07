import { Link, NavLink, Route, Routes, useSearchParams } from 'react-router-dom';
import { LoginButton, useAuth } from './auth.jsx';
import ProblemList from './pages/ProblemList.jsx';
import ProblemDetail from './pages/ProblemDetail.jsx';
import ProblemForm from './pages/ProblemForm.jsx';
import Ranking from './pages/Ranking.jsx';
import Profile from './pages/Profile.jsx';
import Settings from './pages/Settings.jsx';
import ProfileMenu from './components/ProfileMenu.jsx';
import NotMemberDialog from './components/NotMemberDialog.jsx';

export default function App() {
  const { user, loading } = useAuth();
  const [params, setParams] = useSearchParams();
  const closeNotMember = () =>
    setParams((p) => {
      p.delete('login');
      return p;
    }, { replace: true });

  return (
    <>
      <header className="header">
        <div className="container header-inner">
          <Link to="/" className="logo">Sensei</Link>
          <nav className="nav">
            <NavLink to="/" end>문제</NavLink>
            <NavLink to="/ranking">랭킹</NavLink>
            {user && <NavLink to="/upload">올리기</NavLink>}
            {!loading &&
              (user ? (
                <ProfileMenu />
              ) : (
                <LoginButton className="btn btn-white btn-sm" />
              ))}
          </nav>
        </div>
      </header>
      <main className="container main">
        {params.get('login') === 'notmember' && <NotMemberDialog onClose={closeNotMember} />}
        {params.get('login') === 'failed' && <p className="error banner">로그인에 실패했어요. 다시 시도해주세요.</p>}
        <Routes>
          <Route path="/" element={<ProblemList />} />
          <Route path="/problems/:id" element={<ProblemDetail />} />
          <Route path="/upload" element={<ProblemForm />} />
          <Route path="/problems/:id/edit" element={<ProblemForm />} />
          <Route path="/ranking" element={<Ranking />} />
          <Route path="/me" element={<Profile mine />} />
          <Route path="/users/:id" element={<Profile />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<p className="empty">페이지를 찾을 수 없어요.</p>} />
        </Routes>
      </main>
    </>
  );
}
