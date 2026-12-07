import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb, save } from './db.js';

const {
  DISCORD_CLIENT_ID,
  DISCORD_CLIENT_SECRET,
  DISCORD_REDIRECT_URI = 'http://localhost:5173/api/auth/discord/callback',
  DEV_LOGIN,
  NODE_ENV,
} = process.env;

// 이 디스코드 서버에 가입한 사람만 로그인할 수 있다. (빈 문자열이어도 기본값 사용)
const DISCORD_GUILD_ID = process.env.DISCORD_GUILD_ID || '1345059858646569050';

const DISCORD_API = 'https://discord.com/api';
export const discordEnabled = Boolean(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET);
// 디스코드 앱 없이 로컬에서 테스트할 때만 쓰는 로그인. 운영 환경에서는 절대 켜지지 않는다.
export const devLoginEnabled = DEV_LOGIN === 'true' && NODE_ENV !== 'production';

export function avatarUrl(discordUser) {
  if (discordUser.avatar) {
    return `https://cdn.discordapp.com/avatars/${discordUser.id}/${discordUser.avatar}.png?size=128`;
  }
  const index = /^\d+$/.test(discordUser.id) ? Number((BigInt(discordUser.id) >> 22n) % 6n) : 0;
  return `https://cdn.discordapp.com/embed/avatars/${index}.png`;
}

async function upsertUser({ id, username, displayName, avatar }) {
  const db = await getDb();
  const prev = db.users[id];
  // displayName/avatar는 로그인할 때마다 디스코드 값으로 갱신. 사이트 닉네임(nickname)은 유지한다.
  db.users[id] = {
    ...prev,
    id,
    username,
    displayName,
    avatar,
    createdAt: prev?.createdAt ?? new Date().toISOString(),
  };
  await save();
  return db.users[id];
}

// req.user 채우기
export async function loadUser(req, _res, next) {
  const userId = req.session?.userId;
  if (userId) req.user = (await getDb()).users[userId] ?? null;
  next();
}

export function requireLogin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: '로그인이 필요해요.' });
  next();
}

export const authRouter = Router();

authRouter.get('/discord', (req, res) => {
  if (!discordEnabled) return res.status(503).send('디스코드 로그인이 설정되지 않았어요. server/.env를 확인하세요.');
  const state = crypto.randomBytes(16).toString('hex');
  req.session.oauthState = state;
  const params = new URLSearchParams({
    client_id: DISCORD_CLIENT_ID,
    response_type: 'code',
    redirect_uri: DISCORD_REDIRECT_URI,
    scope: 'identify guilds',
    state,
    prompt: 'none',
  });
  res.redirect(`https://discord.com/oauth2/authorize?${params}`);
});

authRouter.get('/discord/callback', async (req, res) => {
  const { code, state } = req.query;
  const expected = req.session.oauthState;
  req.session.oauthState = null;
  if (!code || !state || state !== expected) return res.redirect('/?login=failed');

  try {
    const tokenRes = await fetch(`${DISCORD_API}/oauth2/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: DISCORD_CLIENT_ID,
        client_secret: DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code',
        code: String(code),
        redirect_uri: DISCORD_REDIRECT_URI,
      }),
    });
    if (!tokenRes.ok) throw new Error(`token exchange failed: ${tokenRes.status} ${await tokenRes.text()}`);
    const { access_token } = await tokenRes.json();

    const meRes = await fetch(`${DISCORD_API}/users/@me`, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!meRes.ok) throw new Error(`fetch user failed: ${meRes.status}`);
    const du = await meRes.json();

    // 서버 가입 여부 확인: 가입하지 않았으면 로그인시키지 않는다.
    const guildsRes = await fetch(`${DISCORD_API}/users/@me/guilds`, {
      headers: { Authorization: `Bearer ${access_token}` },
    });
    if (!guildsRes.ok) throw new Error(`fetch guilds failed: ${guildsRes.status}`);
    const guilds = await guildsRes.json();
    if (!guilds.some((g) => g.id === DISCORD_GUILD_ID)) return res.redirect('/?login=notmember');

    const user = await upsertUser({
      id: du.id,
      username: du.username,
      displayName: du.global_name || du.username,
      avatar: avatarUrl(du),
    });
    req.session.userId = user.id;
    res.redirect('/me');
  } catch (err) {
    console.error('[discord login]', err);
    res.redirect('/?login=failed');
  }
});

authRouter.get('/dev-login', async (req, res) => {
  if (!devLoginEnabled) return res.status(404).end();
  const name = String(req.query.name || 'tester').slice(0, 32);
  const id = `dev-${name}`;
  const user = await upsertUser({ id, username: name, displayName: name, avatar: avatarUrl({ id }) });
  req.session.userId = user.id;
  res.redirect('/me');
});

authRouter.post('/logout', (req, res) => {
  req.session = null;
  res.status(204).end();
});
