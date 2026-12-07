// 로컬 server/data/db.json 내용을 Upstash Redis로 올린다. (처음 배포할 때 1회)
//   사용법: server/.env 에 KV_REST_API_URL / KV_REST_API_TOKEN 을 넣고
//           npm run push-db --prefix server            ← Redis에 데이터가 없을 때만 올림
//           npm run push-db --prefix server -- --force ← 이미 있어도 덮어씀
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { redis, REDIS_KEY } from '../db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const file = process.argv.find((a) => a.endsWith('.json')) ?? path.join(__dirname, '..', 'data', 'db.json');
const force = process.argv.includes('--force');

if (!redis) {
  console.error('KV_REST_API_URL / KV_REST_API_TOKEN 환경변수가 없어요. server/.env를 확인하세요.');
  process.exit(1);
}
const text = await fs.readFile(file, 'utf8');
JSON.parse(text); // 깨진 JSON이면 여기서 멈춤
if (!force && (await redis.exists(REDIS_KEY))) {
  console.error(`Redis에 이미 '${REDIS_KEY}' 데이터가 있어요. 덮어쓰려면 --force 를 붙이세요.`);
  process.exit(1);
}
await redis.set(REDIS_KEY, text);
console.log(`${file} → Redis '${REDIS_KEY}' 업로드 완료 (${text.length} bytes)`);
