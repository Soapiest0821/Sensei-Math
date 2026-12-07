export const MAX_DIFFICULTY = 6;
export const RATING_TOP_N = 20;
export const RATING_DIVISOR = 8;

/**
 * 레이팅 = (푼 문제 난이도 상위 20개의 합) / 8, 소수점 셋째 자리부터 버림 (예: 12.3456 → 12.34)
 * 난이도는 소수 첫째 자리까지이므로 0.1 단위 정수로 바꿔 계산해 부동소수점 오차를 피한다.
 */
export function computeRating(solvedProblems) {
  const sorted = [...solvedProblems].sort((a, b) => b.difficulty - a.difficulty || a.id - b.id);
  const tenths = (p) => Math.round(p.difficulty * 10);
  const sumTenths = sorted.slice(0, RATING_TOP_N).reduce((s, p) => s + tenths(p), 0);

  // sumTenths / 10 / 8 을 소수 둘째 자리까지 버림 → floor(sumTenths * 10 / 8) / 100
  const rating = Math.floor((sumTenths * 10) / RATING_DIVISOR) / 100;

  const breakdown = sorted.map((p, i) => {
    const counted = i < RATING_TOP_N;
    return {
      id: p.id,
      code: p.code,
      title: p.title,
      tags: p.tags,
      difficulty: p.difficulty,
      counted,
      contribution: counted ? p.difficulty / RATING_DIVISOR : 0, // 레이팅에 더해지는 점수
      ratio: counted && sumTenths ? tenths(p) / sumTenths : 0, // 레이팅 중 이 문제가 차지하는 비율
    };
  });

  return { rating, solvedCount: sorted.length, breakdown };
}
