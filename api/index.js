// Vercel 서버리스 함수 진입점: /api/* 요청을 Express 앱으로 넘긴다. (vercel.json의 rewrites 참고)
import app from '../server/index.js';

export default app;
