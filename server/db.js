import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Redis } from '@upstash/redis';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = process.env.DB_FILE ? path.resolve(process.env.DB_FILE) : path.join(__dirname, 'data', 'db.json');

// 저장소 선택: Upstash Redis 환경변수가 있으면 Redis(배포용), 없으면 JSON 파일(로컬 개발용).
// Vercel Marketplace의 Upstash 연동은 KV_REST_API_URL / KV_REST_API_TOKEN 을 넣어준다.
const REDIS_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const REDIS_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
export const REDIS_KEY = process.env.REDIS_DB_KEY || 'sensei:db';
export const redis = REDIS_URL && REDIS_TOKEN
  ? new Redis({ url: REDIS_URL, token: REDIS_TOKEN, automaticDeserialization: false })
  : null;

async function readRaw() {
  if (redis) return (await redis.get(REDIS_KEY)) ?? null;
  try {
    return await fs.readFile(DB_FILE, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

async function writeRaw(text) {
  if (redis) {
    await redis.set(REDIS_KEY, text);
    return;
  }
  await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
  const tmp = DB_FILE + '.tmp';
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, DB_FILE);
}

// 서버리스에서는 인스턴스가 여러 개라 메모리 캐시가 낡을 수 있다.
// Redis 모드에서는 요청마다 이 미들웨어로 캐시를 비워 최신 데이터를 다시 읽는다.
export function freshDbPerRequest(_req, _res, next) {
  if (redis) cache = null;
  next();
}

export const FIRST_PROBLEM_ID = 1;

// 간단한 JSON 파일 저장소. 쓰기는 큐로 직렬화해서 동시 요청에도 파일이 깨지지 않게 한다.
//   problems: [{ id, authorSeq, title, tags: [..], difficulty, body, answer, authorId, createdAt }]
//     id = 사이트 전체 식별 번호(주소용) / authorSeq = 출제자별 번호 → 화면에는 "출제자 #authorSeq"
//   authorSeqs: { [userId]: 마지막으로 쓴 출제자별 번호 } (삭제돼도 번호를 재사용하지 않게)
//   users:    { [discordId]: { id, username, displayName(디스코드 이름), nickname?(사이트 닉네임), avatar, createdAt } }
//   solves:   { [userId]: [problemId, ...] }
let cache = null;
let writeQueue = Promise.resolve();

export async function getDb() {
  if (cache) return cache;
  const raw = await readRaw();
  const data = raw ? JSON.parse(raw) : {};
  const isNew = !data.problems;
  cache = { nextProblemId: FIRST_PROBLEM_ID, problems: [], users: {}, solves: {}, authorSeqs: {}, ...data };
  if (isNew) cache.idScheme = 1;
  // 예전 형식(subject 하나) → tags 배열로 변환
  for (const p of cache.problems) {
    if (!p.tags) {
      p.tags = p.subject ? [p.subject] : [];
      delete p.subject;
    }
  }
  let migrated = false;
  if (cache.idScheme !== 1) {
    renumberFromOne(cache);
    migrated = true;
  }
  // 출제자별 번호가 없는 문제에 올린 순서대로 번호 부여
  for (const p of [...cache.problems].sort((a, b) => a.id - b.id)) {
    if (p.authorSeq == null) {
      p.authorSeq = nextAuthorSeq(cache, p.authorId);
      migrated = true;
    }
    p.title ??= '';
  }
  if (migrated) await save();
  return cache;
}

export function nextAuthorSeq(db, authorId) {
  db.authorSeqs[authorId] = (db.authorSeqs[authorId] ?? 0) + 1;
  return db.authorSeqs[authorId];
}

// 1회성 변환: 예전 1000번부터 매기던 문제 번호를 1번부터로 바꾼다. (올린 순서 유지, 풀이 기록도 함께)
function renumberFromOne(db) {
  const map = new Map();
  [...db.problems].sort((a, b) => a.id - b.id).forEach((p, i) => map.set(p.id, i + 1));
  for (const p of db.problems) p.id = map.get(p.id);
  for (const uid of Object.keys(db.solves)) {
    db.solves[uid] = db.solves[uid].filter((id) => map.has(id)).map((id) => map.get(id));
  }
  db.nextProblemId = db.problems.length + 1;
  db.idScheme = 1;
  console.log(`[db] 문제 번호를 1번부터로 바꿨어요: ${[...map].map(([a, b]) => `${a}→${b}`).join(', ') || '(문제 없음)'}`);
}

export function save() {
  const snapshot = JSON.stringify(cache, null, 2);
  // 앞선 쓰기가 실패해도 큐가 막히지 않게 catch 후 이어서 쓴다.
  writeQueue = writeQueue.catch(() => {}).then(() => writeRaw(snapshot));
  return writeQueue;
}
