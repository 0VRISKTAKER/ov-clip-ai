import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { cfg, signingKey } from './config.ts'; import { insert, one, uid, now, J, run } from './db.ts'; import { fail } from './auth.ts'; import { probe } from './render/ffmpeg.ts';
export interface Asset { id: string; owner_id: string; kind: string; mime: string; file: string; bytes: number; width?: number; height?: number; duration?: number; visibility: string; source: string; title: string; meta: any; created_at: number }
const EXT: Record<string, [string, string]> = { png: ['image/png', 'image'], jpg: ['image/jpeg', 'image'], jpeg: ['image/jpeg', 'image'], webp: ['image/webp', 'image'], mp4: ['video/mp4', 'video'], mov: ['video/quicktime', 'video'], webm: ['video/webm', 'video'], wav: ['audio/wav', 'audio'], mp3: ['audio/mpeg', 'audio'], m4a: ['audio/mp4', 'audio'], ogg: ['audio/ogg', 'audio'], srt: ['application/x-subrip', 'text'] };
/** Trust the bytes, not the filename a client sends. */
export function sniff(b: Buffer): string | undefined {
  const h = b.subarray(0, 16);
  if (h.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'png';
  if (h[0] === 0xff && h[1] === 0xd8) return 'jpg';
  const s = h.toString('latin1');
  if (s.startsWith('RIFF')) return s.slice(8, 12) === 'WEBP' ? 'webp' : s.slice(8, 12) === 'WAVE' ? 'wav' : undefined;
  if (s.slice(4, 8) === 'ftyp') return /M4A/.test(s.slice(8, 12)) ? 'm4a' : /qt/.test(s.slice(8, 12)) ? 'mov' : 'mp4';
  if (h.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
  if (s.startsWith('OggS')) return 'ogg';
  if (s.startsWith('ID3') || (h[0] === 0xff && (h[1] & 0xe0) === 0xe0)) return 'mp3';
}
/** Move a finished file into the media store. Files are named by random id, so request input never reaches a path. */
export async function addFile(owner: string, src: string, o: { ext?: string; source: string; title?: string; meta?: any; kind?: string; visibility?: string; keep?: boolean }): Promise<Asset> {
  const ext = (o.ext ?? path.extname(src).slice(1)).toLowerCase(); const t = EXT[ext] ?? fail(415, 'That file type isn’t supported.', 'type');
  const id = uid(), rel = `${id.slice(0, 2)}/${id}.${ext}`, dst = path.join(cfg.media, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  if (o.keep) fs.copyFileSync(src, dst); else { try { fs.renameSync(src, dst); } catch { fs.copyFileSync(src, dst); fs.rmSync(src); } }
  const info = t[1] === 'text' ? {} : await probe(dst).catch(() => ({}));
  const a: Asset = { id, owner_id: owner, kind: o.kind ?? t[1], mime: t[0], file: rel, bytes: fs.statSync(dst).size, visibility: o.visibility ?? 'private', source: o.source, title: (o.title ?? '').slice(0, 200), meta: o.meta ?? {}, created_at: now(), ...info } as Asset;
  const { fps, hasAudio, ...row } = a as any; insert('assets', row); return a;
}
export async function addBuffer(owner: string, b: Buffer, ext: string, o: Omit<Parameters<typeof addFile>[2], 'ext'>) {
  const f = path.join(cfg.tmp, `${uid()}.${ext}`); fs.writeFileSync(f, b); return addFile(owner, f, { ...o, ext });
}
export const getAsset = (id: string | null | undefined): Asset | undefined => { if (!id) return; const a = one('SELECT * FROM assets WHERE id=?', id); if (a) a.meta = J(a.meta, {}); return a; };
export const assetPath = (a: Asset | string) => { const x = typeof a === 'string' ? getAsset(a) : a; if (!x) throw new Error('Missing media file'); return path.join(cfg.media, x.file); };
export const ownAsset = (id: string, user: string) => { const a = getAsset(id); if (!a || a.owner_id !== user) fail(404, 'That file isn’t in your library.', 'not_found'); return a!; };
export const publish = (id?: string | null) => { if (id) run("UPDATE assets SET visibility='public' WHERE id=?", id); };
export function removeAsset(a: Asset) { run('DELETE FROM assets WHERE id=?', a.id); fs.rmSync(path.join(cfg.media, a.file), { force: true }); }

const mac = (id: string, e: number) => crypto.createHmac('sha256', signingKey()).update(`${id}.${e}`).digest('base64url').slice(0, 27);
/** Media links are bearer capabilities that expire, so <video> and AVPlayer can load them without leaking a session. */
export const url = (id?: string | null) => { if (!id) return null; const e = (Math.floor(Date.now() / 36e5) + 13) * 3600; return `/media/${id}?e=${e}&s=${mac(id, e)}`; };
export function verify(id: string, e: number, s: string) { if (!e || e * 1000 < Date.now()) return false; const m = Buffer.from(mac(id, e)), g = Buffer.from(String(s)); return m.length === g.length && crypto.timingSafeEqual(m, g); }
export const view = (a?: Asset | null) => a && ({ id: a.id, kind: a.kind, mime: a.mime, title: a.title, width: a.width, height: a.height, duration: a.duration, bytes: a.bytes, source: a.source, visibility: a.visibility, meta: a.meta, created_at: a.created_at, url: url(a.id) });
