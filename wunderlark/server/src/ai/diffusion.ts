import { spawn } from 'node:child_process'; import path from 'node:path'; import fs from 'node:fs'; import os from 'node:os';
import { enginePath, engineEnv, modelPath, hasModel, ready, devices } from './install.ts'; import { heavy, ramGb } from './compute.ts'; import { stopLlm } from './llm.ts'; import { cfg } from '../config.ts'; import { uid, getSetting } from '../db.ts'; import { ff } from '../render/ffmpeg.ts';
export interface Progress { (p: number, note: string): void }
/** Test seam, see llm.ts. */
export const seam: { image?: (o: ImageReq) => Promise<string>; clip?: (o: ClipReq) => Promise<string> } = {};
export type Aspect = '16:9' | '9:16' | '1:1' | '4:5' | '3:2' | '21:9';
export type Tier = 'light' | 'standard' | 'high';
export async function tier(): Promise<Tier> { const f = getSetting<Tier | 'auto'>('quality', 'auto'); if (f && f !== 'auto') return f; const d = await devices(); const v = Math.max(0, ...d.map(x => x.vram ?? 8)); return !d.length ? 'light' : v >= 15 ? 'high' : 'standard'; }
const AREA: Record<Tier, { image: number; video: number; frames: number; fps: number }> = { light: { image: 640 * 368, video: 512 * 288, frames: 33, fps: 16 }, standard: { image: 1024 * 576, video: 832 * 480, frames: 73, fps: 24 }, high: { image: 1280 * 720, video: 1280 * 704, frames: 97, fps: 24 } };
export function dims(a: Aspect, area: number, step = 32) { const [w, h] = a.split(':').map(Number), r = w / h; const H = Math.sqrt(area / r); return { w: Math.max(256, Math.round(H * r / step) * step), h: Math.max(256, Math.round(H / step) * step) }; }

function sd(args: string[], signal: AbortSignal | undefined, on: Progress | undefined, steps: number) {
  const exe = enginePath('sd'); if (!exe) throw new Error('The camera isn’t installed yet. Add it in Settings.');
  if (ramGb() < (hasModel('llm-plus') ? 28 : 14)) stopLlm();        // the writer and the camera don't both fit on smaller machines
  return new Promise<void>((ok, no) => {
    const p = spawn(exe, [...args, '--diffusion-fa', '-t', String(Math.max(2, os.availableParallelism()))], { env: engineEnv(exe), windowsHide: true, signal }); let log = '';
    const rd = (d: Buffer) => { const s = String(d); log = (log + s).slice(-6000); const m = [...s.matchAll(/(\d+)\/(\d+) - ([\d.]+)(s\/it|it\/s)/g)].pop(); if (m && +m[2] === steps) on?.(.1 + .75 * +m[1] / steps, `Step ${m[1]} of ${steps}`); else if (/decod/i.test(s)) on?.(.88, 'Developing'); };
    p.stdout.on('data', rd); p.stderr.on('data', rd); p.on('error', no);
    p.on('close', c => c === 0 ? ok() : no(new Error('Generation failed: ' + (log.split('\n').filter(l => /\[E\]|error|alloc/i.test(l)).slice(-2).join(' ').slice(0, 300) || `exit ${c}`))));
  });
}
export interface ImageReq { prompt: string; aspect: Aspect; refs?: string[]; init?: string; strength?: number; seed?: number; signal?: AbortSignal; on?: Progress; prio?: number; area?: number }
/** Text-to-image, image-to-image (init) and reference-guided generation (refs keep a face or place consistent). Returns a PNG path. */
export async function image(o: ImageReq): Promise<string> {
  if (seam.image) return seam.image(o);
  if (!ready('picture')) throw new Error('The camera isn’t installed yet. Add it in Settings.');
  const { w, h } = dims(o.aspect, o.area ?? AREA[await tier()].image, 16), out = path.join(cfg.tmp, uid() + '.png');
  await heavy('image', o.prio ?? 5, () => { o.on?.(.05, 'Reading the prompt'); return sd(['--diffusion-model', modelPath('image'), '--vae', modelPath('image-vae'), '--llm', modelPath('image-text'), '--cfg-scale', '1', '--steps', '4', '--sampling-method', 'euler', '-W', String(w), '-H', String(h), '-s', String(o.seed ?? Math.floor(Math.random() * 2 ** 31)), '-p', o.prompt, ...(o.refs ?? []).slice(0, 4).flatMap(r => ['-r', r]), ...(o.init ? ['-i', o.init, '--strength', String(o.strength ?? .7)] : []), '-o', out], o.signal, o.on, 4); }, o.signal);
  if (!fs.existsSync(out)) throw new Error('The camera finished without a picture.');
  return out;
}
export interface ClipReq { prompt: string; image?: string; aspect: Aspect; seconds?: number; seed?: number; signal?: AbortSignal; on?: Progress; prio?: number }
/** Text-to-video, or image-to-video when `image` is given. Returns an MP4 path. */
export async function clip(o: ClipReq): Promise<string> {
  if (seam.clip) return seam.clip(o);
  if (!ready('motion')) throw new Error('Motion isn’t installed yet. Add it in Settings.');
  const t = AREA[await tier()], { w, h } = dims(o.aspect, t.video), id = uid(), raw = path.join(cfg.tmp, id + '.avi'), out = path.join(cfg.tmp, id + '.mp4');
  const frames = Math.min(t.frames, Math.max(17, Math.round((o.seconds ?? 4) * t.fps / 4) * 4 + 1)), light = (await tier()) === 'light' && hasModel('video-tae');
  let init = o.image, tmp: string | undefined;
  if (init) { tmp = path.join(cfg.tmp, id + '-in.png'); await ff(['-i', init, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`, '-frames:v', '1', tmp]); init = tmp; }
  try {
    await heavy('video', o.prio ?? 6, () => { o.on?.(.05, 'Setting up the shot'); return sd(['-M', 'vid_gen', '--diffusion-model', modelPath('video'), ...(light ? ['--tae', modelPath('video-tae')] : ['--vae', modelPath('video-vae'), '--vae-tiling']), '--t5xxl', modelPath('video-text'), '--cfg-scale', '1', '--steps', '4', '--sampling-method', 'euler', '--flow-shift', '5', '-W', String(w), '-H', String(h), '--video-frames', String(frames), '--fps', String(t.fps), '-s', String(o.seed ?? Math.floor(Math.random() * 2 ** 31)), '-p', o.prompt, ...(init ? ['-i', init] : []), '-o', raw], o.signal, o.on, 4); }, o.signal);
    await ff(['-i', raw, '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-an', out]);
  } finally { fs.rmSync(raw, { force: true }); if (tmp) fs.rmSync(tmp, { force: true }); }
  return out;
}
export const motionReady = () => !!seam.clip || ready('motion'); export const pictureReady = () => !!seam.image || ready('picture');
