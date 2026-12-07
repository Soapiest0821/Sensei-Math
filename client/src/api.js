async function request(url, { json, ...options } = {}) {
  if (json !== undefined) {
    options.body = JSON.stringify(json);
    options.headers = { 'Content-Type': 'application/json', ...options.headers };
  }
  const res = await fetch(url, { credentials: 'same-origin', ...options });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `요청 실패 (${res.status})`);
  return data;
}

export const api = {
  me: () => request('/api/me'),
  updateMe: (data) => request('/api/me', { method: 'PATCH', json: data }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  tags: () => request('/api/tags'),
  authors: () => request('/api/authors'),
  list: ({ author, tag, q: query, sort } = {}) => {
    const q = new URLSearchParams();
    if (query) q.set('q', query);
    if (author) q.set('author', author);
    if (tag) q.set('tag', tag);
    if (sort) q.set('sort', sort);
    return request(`/api/problems?${q}`);
  },
  get: (id) => request(`/api/problems/${id}`),
  create: (data) => request('/api/problems', { method: 'POST', json: data }),
  update: (id, data) => request(`/api/problems/${id}`, { method: 'PUT', json: data }),
  remove: (id) => request(`/api/problems/${id}`, { method: 'DELETE' }),
  setSolved: (id, solved) => request(`/api/problems/${id}/solve`, { method: 'PUT', json: { solved } }),
  ranking: () => request('/api/ranking'),
  user: (id) => request(`/api/users/${encodeURIComponent(id)}`),
};

export const MAX_DIFFICULTY = 6;
// 레이팅은 소수 둘째 자리까지 (서버에서 이미 버림 처리됨)
export const formatRating = (r) => Number(r ?? 0).toFixed(2);
