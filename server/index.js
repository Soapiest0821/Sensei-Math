import express from 'express';
import cookieSession from 'cookie-session';
import crypto from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb, save, nextAuthorSeq, freshDbPerRequest, redis } from './db.js';
import { computeRating, MAX_DIFFICULTY } from './rating.js';
import { authRouter, loadUser, requireLogin, discordEnabled, devLoginEnabled } from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
const PORT = process.env.PORT || 4000;
const IS_PROD = process.env.NODE_ENV === 'production';

// 과목 태그 (문제 하나에 여러 개). 이 순서대로 정렬해서 저장한다.
export const TAGS = [
  '중등',
  '공통수학1',
  '공통수학2',
  '대수',
  '미적분1',
  '미적분2',
  '확률과 통계',
  '기하',
  '미적분학',
  '선형대수학',
  '복소해석학',
  '정수론',
  '기타',
];
const MAX_TAGS = 5;
const MAX_BODY = 5000;
const MAX_ANSWER = 1000;
const MAX_TITLE = 50;

let sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  if (IS_PROD) throw new Error('SESSION_SECRET 환경변수가 필요해요.');
  sessionSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[warn] SESSION_SECRET이 없어 임시 키를 사용해요. 서버를 재시작하면 로그인이 풀려요.');
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '100kb' }));
app.use(
  cookieSession({
    name: 'sensei_session',
    keys: [sessionSecret],
    maxAge: 30 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.COOKIE_SECURE === 'true',
  }),
);
app.use(freshDbPerRequest);
app.use(loadUser);
app.use('/api/auth', authRouter);

// ---------- helpers ----------
const solvedSet = (db, userId) => new Set(db.solves[userId] ?? []);

// 화면에 보이는 이름: 사이트 닉네임이 있으면 그것, 없으면 디스코드 이름
const nameOf = (u) => u.nickname || u.displayName;

function publicUser(u) {
  return u ? { id: u.id, displayName: nameOf(u), username: u.username, avatar: u.avatar } : null;
}

const NICKNAME_MIN = 2;
const NICKNAME_MAX = 16;

// 화면에 보이는 문제 번호: "출제자 #n" (출제자가 닉네임을 바꾸면 같이 바뀜)
function problemCode(db, p) {
  const author = db.users[p.authorId];
  return `${author ? nameOf(author) : '알 수 없음'} #${p.authorSeq}`;
}

function userRating(db, userId) {
  const ids = solvedSet(db, userId);
  return computeRating(db.problems.filter((p) => ids.has(p.id)).map((p) => ({ ...p, code: problemCode(db, p) })));
}

// 전체 랭킹 (동점이면 같은 순위)
function buildRanking(db) {
  const rows = Object.values(db.users).map((u) => {
    const { rating, solvedCount } = userRating(db, u.id);
    return { user: publicUser(u), rating, solvedCount };
  });
  rows.sort((a, b) => b.rating - a.rating || b.solvedCount - a.solvedCount || a.user.displayName.localeCompare(b.user.displayName));
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].rating === r.rating ? rows[i - 1].rank : i + 1;
  });
  return rows;
}

function solverCount(db, problemId) {
  return Object.values(db.solves).filter((ids) => ids.includes(problemId)).length;
}

function serializeProblem(db, p, viewer, { withAnswer = false } = {}) {
  const { answer, authorId, ...rest } = p;
  return {
    ...rest,
    code: problemCode(db, p),
    author: publicUser(db.users[authorId]),
    hasAnswer: Boolean(answer),
    ...(withAnswer && { answer }),
    solved: viewer ? solvedSet(db, viewer.id).has(p.id) : false,
    solverCount: solverCount(db, p.id),
  };
}

async function findProblem(idParam) {
  const db = await getDb();
  const problem = db.problems.find((p) => p.id === Number(idParam));
  if (!problem) throw new HttpError(404, '문제를 찾을 수 없어요.');
  return { db, problem };
}

// ---------- routes ----------
app.get('/api/me', async (req, res) => {
  const db = await getDb();
  const me = req.user
    ? {
        ...publicUser(req.user),
        nickname: req.user.nickname ?? '',
        discordName: req.user.displayName,
        rating: userRating(db, req.user.id).rating,
      }
    : null;
  res.json({ user: me, auth: { discord: discordEnabled, devLogin: devLoginEnabled } });
});

// 설정: 닉네임 변경. 빈 문자열이면 디스코드 이름으로 되돌린다.
app.patch('/api/me', requireLogin, async (req, res) => {
  if (!('nickname' in req.body)) throw new HttpError(400, '바꿀 항목이 없어요.');
  const nickname = String(req.body.nickname ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const db = await getDb();
  const me = db.users[req.user.id];

  if (nickname) {
    if (/[\p{C}]/u.test(nickname)) throw new HttpError(400, '닉네임에 쓸 수 없는 문자가 있어요.');
    const len = [...nickname].length;
    if (len < NICKNAME_MIN || len > NICKNAME_MAX) {
      throw new HttpError(400, `닉네임은 ${NICKNAME_MIN}~${NICKNAME_MAX}자여야 해요.`);
    }
    const key = nickname.toLowerCase();
    // 다른 유저의 닉네임뿐 아니라 디스코드 이름과도 겹치지 않게 (그 유저가 닉네임을 되돌릴 때 충돌 방지)
    const taken = Object.values(db.users).some(
      (u) => u.id !== me.id && [u.nickname, u.displayName].some((n) => n && n.toLowerCase() === key),
    );
    if (taken) throw new HttpError(409, '이미 다른 유저가 쓰고 있는 이름이에요.');
    me.nickname = nickname;
  } else {
    delete me.nickname;
  }
  await save();
  res.json({ ...publicUser(me), nickname: me.nickname ?? '', discordName: me.displayName });
});

app.get('/api/tags', (_req, res) => res.json(TAGS));

// 문제를 올린 적 있는 출제자 목록 (문제 많은 순)
app.get('/api/authors', async (_req, res) => {
  const db = await getDb();
  const counts = new Map();
  for (const p of db.problems) counts.set(p.authorId, (counts.get(p.authorId) ?? 0) + 1);
  const authors = [...counts]
    .filter(([id]) => db.users[id])
    .map(([id, problemCount]) => ({ ...publicUser(db.users[id]), problemCount }))
    .sort((a, b) => b.problemCount - a.problemCount || a.displayName.localeCompare(b.displayName));
  res.json(authors);
});

// 검색용 정규화: 대소문자·공백 차이 무시
const normalize = (s) => String(s ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

// 본문 검색용: 수식 구분자($, $$, \( \), \[ \])를 빼서 "x=3"으로 "$x=3$"도 찾게
const stripMathDelimiters = (s) => String(s ?? '').replace(/\\[()[\]]|(?<!\\)\$/g, '');

// GET /api/problems?author=<userId>&tag=미적분2&q=<제목·본문 검색어>&sort=newest|oldest|easy|hard
app.get('/api/problems', async (req, res) => {
  const db = await getDb();
  const { author, tag, sort = 'newest' } = req.query;
  const q = normalize(req.query.q);
  const sorters = {
    newest: (a, b) => b.id - a.id,
    oldest: (a, b) => a.id - b.id,
    easy: (a, b) => a.difficulty - b.difficulty || a.id - b.id,
    hard: (a, b) => b.difficulty - a.difficulty || a.id - b.id,
  };
  const list = db.problems
    .filter((p) => (!author || p.authorId === author) && (!tag || p.tags.includes(tag)))
    .filter((p) => !q || normalize(p.title).includes(q) || normalize(stripMathDelimiters(p.body)).includes(q))
    .sort(sorters[sort] ?? sorters.newest)
    .map((p) => serializeProblem(db, p, req.user));
  res.json(list);
});

app.get('/api/problems/:id', async (req, res) => {
  const { db, problem } = await findProblem(req.params.id);
  res.json(serializeProblem(db, problem, req.user, { withAnswer: true }));
});

// 올리기/수정 공통 입력 검증
function parseProblemInput(input) {
  const picked = Array.isArray(input.tags) ? input.tags.map(String) : [];
  const tags = TAGS.filter((t) => picked.includes(t));
  if (tags.length === 0) throw new HttpError(400, '태그를 하나 이상 선택해주세요.');
  if (tags.length > MAX_TAGS) throw new HttpError(400, `태그는 최대 ${MAX_TAGS}개까지 고를 수 있어요.`);

  const difficulty = Math.round(Number(input.difficulty) * 10) / 10;
  if (input.difficulty === '' || input.difficulty == null || !Number.isFinite(difficulty) || difficulty < 0 || difficulty > MAX_DIFFICULTY) {
    throw new HttpError(400, `난이도는 0.0 ~ ${MAX_DIFFICULTY}.0 사이여야 해요.`);
  }

  const body = String(input.body ?? '').trim();
  if (!body) throw new HttpError(400, '문제 내용을 입력해주세요.');
  if (body.length > MAX_BODY) throw new HttpError(400, `문제 내용은 ${MAX_BODY}자 이하여야 해요.`);
  const answer = String(input.answer ?? '').trim().slice(0, MAX_ANSWER);

  const title = String(input.title ?? '').replace(/\s+/g, ' ').trim();
  if ([...title].length > MAX_TITLE) throw new HttpError(400, `제목은 ${MAX_TITLE}자 이하여야 해요.`);

  return { title, tags, difficulty, body, answer };
}

async function findOwnProblem(req) {
  const found = await findProblem(req.params.id);
  if (found.problem.authorId !== req.user.id) throw new HttpError(403, '내가 올린 문제만 수정·삭제할 수 있어요.');
  return found;
}

app.post('/api/problems', requireLogin, async (req, res) => {
  const fields = parseProblemInput(req.body);
  const db = await getDb();
  const problem = {
    id: db.nextProblemId++,
    authorSeq: nextAuthorSeq(db, req.user.id),
    ...fields,
    authorId: req.user.id,
    createdAt: new Date().toISOString(),
  };
  db.problems.push(problem);
  await save();
  res.status(201).json(serializeProblem(db, problem, req.user, { withAnswer: true }));
});

app.put('/api/problems/:id', requireLogin, async (req, res) => {
  const { db, problem } = await findOwnProblem(req);
  Object.assign(problem, parseProblemInput(req.body), { updatedAt: new Date().toISOString() });
  await save();
  res.json(serializeProblem(db, problem, req.user, { withAnswer: true }));
});

app.delete('/api/problems/:id', requireLogin, async (req, res) => {
  const { db, problem } = await findOwnProblem(req);
  db.problems = db.problems.filter((p) => p.id !== problem.id);
  for (const uid of Object.keys(db.solves)) db.solves[uid] = db.solves[uid].filter((id) => id !== problem.id);
  await save();
  res.status(204).end();
});

// 풀었음/못 풀었음은 본인이 직접 표시한다. body: { solved: boolean }
app.put('/api/problems/:id/solve', requireLogin, async (req, res) => {
  const { db, problem } = await findProblem(req.params.id);
  const ids = solvedSet(db, req.user.id);
  if (req.body.solved) ids.add(problem.id);
  else ids.delete(problem.id);
  db.solves[req.user.id] = [...ids];
  await save();
  res.json({ solved: ids.has(problem.id), rating: userRating(db, req.user.id).rating });
});

app.get('/api/ranking', async (_req, res) => {
  res.json(buildRanking(await getDb()));
});

app.get('/api/users/:id', async (req, res) => {
  const db = await getDb();
  const user = db.users[req.params.id];
  if (!user) throw new HttpError(404, '유저를 찾을 수 없어요.');
  const ranking = buildRanking(db);
  const { rating, solvedCount, breakdown } = userRating(db, user.id);
  res.json({
    user: publicUser(user),
    rating,
    solvedCount,
    rank: ranking.find((r) => r.user.id === user.id)?.rank ?? null,
    totalUsers: ranking.length,
    uploadedCount: db.problems.filter((p) => p.authorId === user.id).length,
    breakdown,
  });
});

app.use('/api', (_req, _res) => {
  throw new HttpError(404, '없는 API예요.');
});

// 빌드된 React 앱 제공 (npm run build 후 npm start)
if (existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
}

app.use((err, _req, res, _next) => {
  const status = err.status ?? err.statusCode ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? '서버 오류가 발생했어요.' : err.message });
});

export default app;

// Vercel에서는 api/index.js가 app을 함수로 감싸 실행하므로 직접 listen하지 않는다.
if (!process.env.VERCEL) app.listen(PORT, () => {
  console.log(`Sensei server → http://localhost:${PORT} (저장소: ${redis ? 'Upstash Redis' : 'JSON 파일'})`);
  if (!discordEnabled) console.warn('[warn] DISCORD_CLIENT_ID / DISCORD_CLIENT_SECRET이 없어 디스코드 로그인이 꺼져 있어요.');
  if (devLoginEnabled) console.warn('[warn] 개발용 로그인(DEV_LOGIN)이 켜져 있어요.');
});
