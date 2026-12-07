import { Link } from 'react-router-dom';

// linked: 태그를 누르면 그 태그로 필터된 목록으로 이동 (카드 안처럼 이미 링크 안이면 false)
export default function Tags({ tags = [], linked = false }) {
  return (
    <span className="tags">
      {tags.map((t) =>
        linked ? (
          <Link key={t} to={`/?tag=${encodeURIComponent(t)}`} className="badge badge-link">#{t}</Link>
        ) : (
          <span key={t} className="badge">#{t}</span>
        ),
      )}
    </span>
  );
}
