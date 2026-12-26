import path from 'node:path'; import os from 'node:os'; import fs from 'node:fs'; import crypto from 'node:crypto';

const defaultHome = process.platform === 'win32'
  ? path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'Wunderlark')
  : path.join(os.homedir(), '.wunderlark');

export const cfg = {
  port: Number(process.env.PORT ?? 4747),
  /** Loopback by default. The desktop app switches this to 0.0.0.0 only when the owner turns on phone access. */
  host: process.env.WL_HOST ?? '127.0.0.1',
  home: process.env.WL_HOME ?? defaultHome,
  webDir: process.env.WL_WEB ?? path.resolve(import.meta.dirname, '../../web/dist'),
  publicUrl: process.env.WL_PUBLIC_URL ?? '',
  trustProxy: process.env.WL_TRUST_PROXY === '1',
  openSignup: process.env.WL_OPEN_SIGNUP !== '0',
  get db() { return path.join(cfg.home, 'wunderlark.db'); },
  get media() { return path.join(cfg.home, 'media'); },
  get models() { return process.env.WL_MODELS ?? path.join(cfg.home, 'models'); },
  get engines() { return process.env.WL_ENGINES ?? path.join(cfg.home, 'engines'); },
  get tmp() { return path.join(cfg.home, 'tmp'); },
};

export function ensureDirs() {
  for (const d of [cfg.home, cfg.media, cfg.models, cfg.engines, cfg.tmp]) fs.mkdirSync(d, { recursive: true });
}

let secret: Buffer | undefined;
/** Per-install signing key, created on first run with owner-only permissions. Never logged or returned by the API. */
export function signingKey() {
  if (secret) return secret;
  const f = path.join(cfg.home, 'secret.key');
  try { secret = fs.readFileSync(f); } catch { secret = crypto.randomBytes(32); fs.writeFileSync(f, secret, { mode: 0o600 }); }
  return secret;
}
