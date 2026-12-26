import crypto from 'node:crypto'; import { promisify } from 'node:util'; import type { FastifyRequest } from 'fastify';
import { one, run, insert, uid, now, J } from './db.ts';
const scrypt = promisify(crypto.scrypt) as (p: string, s: Buffer, n: number, o: crypto.ScryptOptions) => Promise<Buffer>;
const N = 1 << 15, OPT = { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 };
export class HttpError extends Error { status: number; code: string; constructor(status: number, message: string, code = 'error') { super(message); this.status = status; this.code = code; } }
export const fail = (status: number, message: string, code?: string): never => { throw new HttpError(status, message, code); };

export async function hashPw(pw: string) { const s = crypto.randomBytes(16); return `${s.toString('base64')}.${(await scrypt(pw, s, 32, OPT)).toString('base64')}`; }
export async function checkPw(pw: string, stored: string) { const [s, h] = stored.split('.'); const a = await scrypt(pw, Buffer.from(s, 'base64'), 32, OPT); return crypto.timingSafeEqual(a, Buffer.from(h, 'base64')); }
const DUMMY = hashPw('not-a-real-password');
const sha = (t: string) => crypto.createHash('sha256').update(t).digest('hex');

export interface User { id: string; handle: string; name: string; bio: string; avatar_asset: string | null; role: string; settings: any; suspended: number }
export async function register(o: { handle: string; name: string; password: string; adult: boolean }) {
  if (!/^[a-z0-9_]{3,20}$/i.test(o.handle)) fail(400, 'Handles are 3 to 20 letters, numbers or underscores.', 'bad_handle');
  if (/wunderlark|admin|support|official|moderator/i.test(o.handle)) fail(400, 'That handle is reserved.', 'reserved');
  if (o.password.length < 10) fail(400, 'Use at least 10 characters for your password.', 'weak_password');
  if (!o.adult) fail(403, 'Wunderlark is for people aged 18 and over.', 'age');
  if (one('SELECT 1 FROM users WHERE handle=?', o.handle)) fail(409, 'That handle is taken.', 'taken');
  const pw = await hashPw(o.password), id = uid();
  // The first account on an install owns it.
  const role = one('SELECT 1 FROM users') ? 'user' : 'admin';
  insert('users', { id, handle: o.handle, name: o.name.trim().slice(0, 50) || o.handle, pw, role, adult: 1, created_at: now() });
  return id;
}
export async function login(handle: string, password: string) {
  const u = one('SELECT * FROM users WHERE handle=?', handle);
  const ok = await checkPw(password, u?.pw ?? await DUMMY);           // same work whether or not the handle exists
  if (!u || !ok) fail(401, 'That handle and password don’t match.', 'bad_login');
  if (u.suspended) fail(403, 'This account is suspended.', 'suspended');
  return u.id as string;
}
export function createSession(userId: string, device = '') {
  const t = crypto.randomBytes(32).toString('base64url');
  insert('sessions', { token_hash: sha(t), user_id: userId, device: device.slice(0, 120), created_at: now(), expires_at: now() + 60 * 864e5 });
  return t;
}
export const endSession = (t: string) => { run('DELETE FROM sessions WHERE token_hash=?', sha(t)); };
export const tokenOf = (r: FastifyRequest) => { const h = r.headers.authorization; return h?.startsWith('Bearer ') ? h.slice(7) : (r as any).cookies?.wl as string | undefined; };
export function userByToken(t?: string): User | undefined {
  if (!t) return;
  const u = one('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.suspended=0', sha(t), now());
  if (u) { delete u.pw; u.settings = J(u.settings, {}); }
  return u;
}
export const me = (r: FastifyRequest): User => (r as any).user ?? fail(401, 'Sign in to continue.', 'signin');
export const admin = (r: FastifyRequest): User => { const u = me(r); if (u.role !== 'admin') fail(403, 'Only the owner of this Wunderlark can do that.', 'admin'); return u; };
