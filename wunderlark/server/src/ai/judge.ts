import path from 'node:path'; import fs from 'node:fs'; import sharp from 'sharp'; import { hub } from './hub.ts'; import { cfg } from '../config.ts';
const once = <T>(f: () => Promise<T>) => { let p: Promise<T> | undefined; return () => p ??= f().catch(e => { p = undefined; throw e; }); };
/** Test seam, see llm.ts. */
export const seam: { off?: boolean } = {};
const embedder = once(async () => (await hub()).pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8', device: 'cpu' }));
export async function embed(t: string): Promise<Float32Array> {
  if (seam.off) { const v = new Float32Array(384); for (const w of t.toLowerCase().match(/[a-z]{3,}/g) ?? []) { let h = 7; for (const c of w.slice(0, 6)) h = (h * 31 + c.charCodeAt(0)) >>> 0; v[h % 384] += 1; } const n = Math.hypot(...v) || 1; return v.map(x => x / n); }
  const r: any = await (await embedder())(t.slice(0, 1500), { pooling: 'mean', normalize: true }); return Float32Array.from(r.data);
}
export const cos = (a: Float32Array, b: Float32Array) => { let d = 0, x = 0, y = 0; for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; x += a[i] ** 2; y += b[i] ** 2; } return d / (Math.sqrt(x * y) || 1); };
export const toBlob = (v: Float32Array) => new Uint8Array(v.buffer, v.byteOffset, v.byteLength); export const fromBlob = (b: Uint8Array) => new Float32Array(b.slice().buffer);

const clip = once(async () => { const { CLIPModel, AutoProcessor, AutoTokenizer } = await hub(); return { m: await CLIPModel.from_pretrained('Xenova/clip-vit-base-patch32', { dtype: 'q8', device: 'cpu' }), p: await AutoProcessor.from_pretrained('Xenova/clip-vit-base-patch32'), t: await AutoTokenizer.from_pretrained('Xenova/clip-vit-base-patch32') }; });
/** Prompt adherence and similarity to a reference picture, both measured, not guessed. */
export async function lookAt(file: string, text: string, ref?: string): Promise<{ text: number; ref?: number }> {
  if (seam.off) return { text: .3, ref: ref ? .8 : undefined };
  const { m, p, t } = await clip(), { RawImage } = await hub(); const imgs = await Promise.all([file, ...(ref ? [ref] : [])].map(f => RawImage.read(f)));
  const out: any = await m({ ...t([text.slice(0, 300)], { padding: true, truncation: true }), ...await p(imgs) }); const E = out.image_embeds.dims[1], I = out.image_embeds.data as Float32Array, T = Float32Array.from(out.text_embeds.data);
  const a = I.slice(0, E); return { text: cos(a, T), ref: ref ? cos(a, I.slice(E, 2 * E)) : undefined };
}
const nsfw = once(async () => (await hub()).pipeline('image-classification', 'AdamCodd/vit-base-nsfw-detector', { dtype: 'q8', device: 'cpu' }));
export async function unsafePicture(file: string): Promise<number> { if (seam.off) return 0; const r: any = await (await nsfw())(file); return r.find((x: any) => x.label === 'nsfw')?.score ?? 0; }
const toxic = once(async () => (await hub()).pipeline('text-classification', 'Xenova/toxic-bert', { dtype: 'q8', device: 'cpu' }));
export async function toxicity(t: string): Promise<Record<string, number>> { if (seam.off) return {}; const r: any = await (await toxic())(t.slice(0, 1500), { top_k: 6 } as any); return Object.fromEntries((Array.isArray(r) ? r : [r]).map((x: any) => [x.label, x.score])); }

const yunet = once(async () => {
  const f = path.join(cfg.models, 'onnx', 'yunet.onnx');
  if (!fs.existsSync(f)) { const r = await fetch('https://huggingface.co/opencv/face_detection_yunet/resolve/main/face_detection_yunet_2023mar.onnx'); if (!r.ok) throw new Error('Could not download the face finder.'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  const ort = await import('onnxruntime-node'); return ort.InferenceSession.create(f);
});
export interface Face { x: number; y: number; w: number; h: number; score: number; /** right eye, left eye, nose, right mouth corner, left mouth corner */ pts: [number, number][] }
/** Finds faces in a raw RGB frame. Location only: nothing here identifies a person. */
export async function faces(rgb: Buffer, W: number, H: number): Promise<Face[]> {
  const S = 640, k = Math.min(S / W, S / H), w = Math.round(W * k), h = Math.round(H * k);
  const px = await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).resize(w, h).extend({ right: S - w, bottom: S - h, background: '#000' }).raw().toBuffer();
  const d = new Float32Array(3 * S * S); for (let i = 0; i < S * S; i++) { d[i] = px[i * 3 + 2]; d[S * S + i] = px[i * 3 + 1]; d[2 * S * S + i] = px[i * 3]; }
  const ort = await import('onnxruntime-node'), s = await yunet(), o = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', d, [1, 3, S, S]) }), res: Face[] = [];
  for (const st of [8, 16, 32]) { const c = o['cls_' + st].data as Float32Array, ob = o['obj_' + st].data as Float32Array, b = o['bbox_' + st].data as Float32Array, kp = o['kps_' + st].data as Float32Array, n = S / st;
    for (let i = 0; i < n * n; i++) { const sc = Math.sqrt(Math.max(0, Math.min(1, c[i])) * Math.max(0, Math.min(1, ob[i]))); if (sc < .6) continue; const cx = (i % n + b[i * 4]) * st, cy = (Math.floor(i / n) + b[i * 4 + 1]) * st, bw = Math.exp(b[i * 4 + 2]) * st, bh = Math.exp(b[i * 4 + 3]) * st; res.push({ x: (cx - bw / 2) / k, y: (cy - bh / 2) / k, w: bw / k, h: bh / k, score: sc, pts: [0, 1, 2, 3, 4].map(j => [(i % n + kp[i * 10 + j * 2]) * st / k, (Math.floor(i / n) + kp[i * 10 + j * 2 + 1]) * st / k]) }); } }
  res.sort((a, b) => b.score - a.score); const keep: Face[] = [];
  for (const f of res) if (!keep.some(g => { const ix = Math.max(0, Math.min(f.x + f.w, g.x + g.w) - Math.max(f.x, g.x)), iy = Math.max(0, Math.min(f.y + f.h, g.y + g.h) - Math.max(f.y, g.y)), I = ix * iy; return I / (f.w * f.h + g.w * g.h - I) > .3; })) keep.push(f);
  return keep;
}
