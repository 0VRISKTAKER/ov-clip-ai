/**
 * MouthSync: drives a talking mouth from the voice model's own phoneme timings.
 * Finds the face in each frame, then warps the lower face open and closed around the lip line. It is a 2D warp, not a
 * neural re-render: convincing in medium shots and stylised work, visible in extreme close-ups. The provider boundary
 * in production/tools.ts is where a neural lip-sync model plugs in when the machine can run one.
 */
import fs from 'node:fs'; import { ff, probe } from './ffmpeg.ts'; import { faces, type Face } from '../ai/judge.ts';
type V = { t: number; d: number; open: number; wide: number };
/** Critically damped follow of the viseme track, so lips glide between shapes instead of snapping. */
export function mouthTrack(v: V[], n: number, fps: number, offset = 0) {
  const o = new Float32Array(n), w = new Float32Array(n); let a = 0, b = .4, j = 0;
  for (let i = 0; i < n; i++) { const t = i / fps - offset + .035; while (j < v.length - 1 && v[j].t + v[j].d < t) j++; const s = v[j], on = s && t >= s.t && t < s.t + s.d; a += ((on ? s.open : 0) - a) * Math.min(1, 26 / fps); b += ((on ? s.wide : .4) - b) * Math.min(1, 18 / fps); o[i] = a; w[i] = b; }
  return { open: o, wide: w };
}
export function warp(src: Buffer, W: number, H: number, f: Face, open: number, wide: number): Buffer {
  if (open < .03) return src; const dst = Buffer.from(src);
  const [rm, lm] = [f.pts[3], f.pts[4]], cx = (rm[0] + lm[0]) / 2, cy = (rm[1] + lm[1]) / 2, ang = Math.atan2(lm[1] - rm[1], lm[0] - rm[0]), ca = Math.cos(ang), sa = Math.sin(ang), mw = Math.hypot(lm[0] - rm[0], lm[1] - rm[1]) || f.w * .35, eye = [(f.pts[0][0] + f.pts[1][0]) / 2, (f.pts[0][1] + f.pts[1][1]) / 2];
  if (mw < 9) return src; const hw = mw * (.36 + .1 * wide), gap = Math.min(mw * .33, f.h * .09) * open, R = Math.max(12, f.h * .36), side = f.w * .5; // hw: half-width of the opening
  const x0 = Math.max(0, Math.floor(cx - side * 1.4)), x1 = Math.min(W - 1, Math.ceil(cx + side * 1.4)), y0 = Math.max(0, Math.floor(cy - R * .5)), y1 = Math.min(H - 1, Math.ceil(cy + R * 1.5));
  // Sample local lip colour so the inside of the mouth sits in the scene's light.
  const p0 = (Math.round(cy) * W + Math.round(cx)) * 3, lum = (src[p0] * .5 + src[p0 + 1] * .35 + src[p0 + 2] * .15) / 255;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const dx = x - cx, dy = y - cy, u = dx * ca + dy * sa, v = -dx * sa + dy * ca, nx = u / hw, arch = Math.max(0, 1 - nx * nx), fall = Math.max(0, 1 - Math.abs(u) / side); if (fall <= 0) continue;
    const g = gap * arch, up = g * .22, dn = g * .78, i = (y * W + x) * 3;
    if (v > -up && v < dn && arch > 0) { // inside
      const k = (v + up) / (up + dn || 1), edge = Math.min(1, Math.min(v + up, dn - v) / 1.6), teeth = k < .34 && Math.abs(nx) < .72 && open > .3 ? (1 - k / .34) * .55 : 0; const c = [40 + 150 * teeth, 14 + 160 * teeth, 14 + 150 * teeth].map(q => q * (.35 + lum));
      for (let q = 0; q < 3; q++) dst[i + q] = Math.round(src[i + q] * (1 - edge) + c[q] * edge); continue;
    }
    // Skin: lower lip and jaw travel down with a smooth falloff to the chin; upper lip lifts slightly.
    const jaw = gap * .78 * Math.min(1, fall * 1.6) * (arch > 0 ? Math.max(arch, .35 * fall) : .35 * fall); let sv = v;
    if (v >= 0) { const q = Math.min(1, Math.max(0, v - dn) / R); if (q >= 1) continue; const s = 1 - q * q * (3 - 2 * q); sv = v - jaw * s; if (sv < 0) sv = 0; } else { const q = Math.min(1, (-v - up) / (R * .4)); if (q >= 1) continue; sv = v + up * (1 - q); if (sv > 0) sv = 0; }
    if (Math.abs(sv - v) < .05) continue; const sx = cx + u * ca - sv * sa, sy = cy + u * sa + sv * ca, X = Math.max(0, Math.min(W - 2, Math.floor(sx))), Y = Math.max(0, Math.min(H - 2, Math.floor(sy))), fx = sx - X, fy = sy - Y, a = (Y * W + X) * 3;
    for (let q = 0; q < 3; q++) dst[i + q] = Math.round((src[a + q] * (1 - fx) + src[a + 3 + q] * fx) * (1 - fy) + (src[a + W * 3 + q] * (1 - fx) + src[a + W * 3 + 3 + q] * fx) * fy);
  }
  return dst;
}
const lerp = (a: Face, b: Face, k: number): Face => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, score: b.score, pts: a.pts.map((p, i) => [p[0] + (b.pts[i][0] - p[0]) * k, p[1] + (b.pts[i][1] - p[1]) * k] as [number, number]) });
export interface SyncResult { file: string; coverage: number; reason?: string }
/** `src` is a clip or a still. Returns a new video with the largest (or nearest to `aim`) face speaking. */
export async function lipsync(src: string, visemes: V[], o: { seconds: number; offset?: number; fps?: number; out: string; aim?: 'left' | 'right'; signal?: AbortSignal }): Promise<SyncResult> {
  const info = await probe(src), still = !info.duration, fps = o.fps ?? Math.min(24, info.fps ?? 24), W = Math.floor(info.width! / 2) * 2, H = Math.floor(info.height! / 2) * 2, n = Math.max(1, Math.round(o.seconds * fps)), FB = W * H * 3;
  const { out: raw } = await ff(['-i', src, '-vf', `scale=${W}:${H},fps=${fps}`, ...(still ? ['-frames:v', '1'] : ['-t', String(o.seconds)]), '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { signal: o.signal });
  const have = Math.floor(raw.length / FB); if (!have) throw new Error('Could not read the shot.'); const at = (i: number) => { const k = Math.min(have - 1, i); return raw.subarray(k * FB, k * FB + FB); };
  // Detect every third frame, then interpolate: mouths don't teleport.
  const step = 3, keys = new Map<number, Face>(); let last: Face | undefined;
  for (let i = 0; i < Math.min(n, have) + step; i += step) { const k = Math.min(have - 1, i); const l = await faces(at(k), W, H); const f = last ? l.sort((a, b) => Math.hypot(a.x - last!.x, a.y - last!.y) - Math.hypot(b.x - last!.x, b.y - last!.y))[0] : o.aim && l.length > 1 ? l.sort((a, b) => o.aim === 'left' ? a.x - b.x : b.x - a.x)[0] : l.sort((a, b) => b.w * b.h - a.w * a.h)[0]; if (f) { keys.set(i, f); last = f; } if (still) break; }
  const first = [...keys.values()][0], coverage = keys.size / Math.max(1, still ? 1 : Math.ceil((Math.min(n, have) + step) / step));
  if (!first || first.w < W * .06) return { file: src, coverage: 0, reason: first ? 'The face is too small to animate' : 'No face in the shot' };
  const { open, wide } = mouthTrack(visemes, n, fps, o.offset ?? 0), tmp = o.out + '.rgb', fd = fs.openSync(tmp, 'w'); let prev = first, face = first;
  for (let i = 0; i < n; i++) { const a = Math.floor(i / step) * step, A = keys.get(a) ?? prev, B = keys.get(a + step) ?? A; const target = lerp(A, B, (i - a) / step); face = i ? lerp(face, target, .6) : target; prev = A; fs.writeSync(fd, warp(at(i) as Buffer, W, H, face, open[i], wide[i])); if (i % 8 === 0) await new Promise(r => setImmediate(r)); }
  fs.closeSync(fd);
  try { await ff(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${W}x${H}`, '-r', String(fps), '-i', tmp, '-c:v', 'libx264', '-crf', '15', '-pix_fmt', 'yuv420p', o.out], { signal: o.signal }); } finally { fs.rmSync(tmp, { force: true }); }
  return { file: o.out, coverage };
}
