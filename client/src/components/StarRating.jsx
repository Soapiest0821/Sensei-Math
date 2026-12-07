import { MAX_DIFFICULTY } from '../api.js';

// 소수점 난이도를 별에 부분적으로 채워서 보여준다. (예: 1.2 → ★ + 별 20%)
export default function StarRating({ value, size = '1rem', showValue = true }) {
  const v = Math.max(0, Math.min(MAX_DIFFICULTY, Number(value) || 0));
  // 별은 5개까지만 표시하고, 최고 난이도(6.0)일 때만 6번째 별을 보여준다
  const starCount = v >= MAX_DIFFICULTY ? MAX_DIFFICULTY : 5;
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`난이도 ${v.toFixed(1)} / ${MAX_DIFFICULTY}`}>
      <span className="stars-icons" aria-hidden="true">
        {Array.from({ length: starCount }, (_, i) => {
          const fill = Math.max(0, Math.min(1, v - i)) * 100;
          return (
            <span className="star" key={i}>
              <span className="star-empty">★</span>
              <span className="star-fill" style={{ width: `${fill}%` }}>★</span>
            </span>
          );
        })}
      </span>
      {showValue && <span className="stars-value">({v.toFixed(1)}점)</span>}
    </span>
  );
}
