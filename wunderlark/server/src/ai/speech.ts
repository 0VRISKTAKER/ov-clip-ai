import fs from 'node:fs'; import path from 'node:path'; import { phonemize as espeak } from 'phonemizer';
import { AutoTokenizer, StyleTextToSpeech2Model, Tensor, pipeline, env } from '@huggingface/transformers';
import { cfg } from '../config.ts'; import { ff } from '../render/ffmpeg.ts';
env.cacheDir = path.join(cfg.models, 'onnx'); env.allowLocalModels = false;
export const RATE = 24000;
const KOKORO = 'onnx-community/Kokoro-82M-v1.0-ONNX-timestamped';
export interface Voice { id: string; name: string; accent: 'American' | 'British'; gender: 'female' | 'male'; tone: string }
const V = (id: string, tone: string): Voice => ({ id, name: id.slice(3)[0].toUpperCase() + id.slice(4), accent: id[0] === 'a' ? 'American' : 'British', gender: id[1] === 'f' ? 'female' : 'male', tone });
export const VOICES: Voice[] = [V('af_heart', 'warm, intimate, quick to laugh'), V('af_bella', 'rich, assured, a little smoky'), V('af_nicole', 'hushed, close, confiding'), V('af_aoede', 'bright, musical, curious'), V('af_kore', 'level, direct, composed'), V('af_sarah', 'friendly, plain-spoken'), V('af_nova', 'crisp, modern, brisk'), V('af_sky', 'light, youthful adult'), V('af_alloy', 'neutral, dry'), V('af_jessica', 'animated, chatty'), V('af_river', 'soft, even, thoughtful'),
  V('am_michael', 'steady, trustworthy, mid-weight'), V('am_fenrir', 'gruff, forceful'), V('am_puck', 'playful, nimble, sly'), V('am_onyx', 'deep, slow, grave'), V('am_echo', 'even, reserved'), V('am_eric', 'earnest, open'), V('am_liam', 'easy-going, young adult'), V('am_adam', 'low, blunt'), V('am_santa', 'old, hearty, weathered'),
  V('bf_emma', 'poised, warm, precise'), V('bf_isabella', 'velvety, knowing'), V('bf_alice', 'clipped, bright'), V('bf_lily', 'gentle, wistful'), V('bm_george', 'mature, measured, authoritative'), V('bm_fable', 'storyteller, lively'), V('bm_lewis', 'gravelly, tired, kind'), V('bm_daniel', 'smooth, formal')];
/** Test seam, see llm.ts. */
export const seam: { speak?: (t: string, v: string, s: number) => Promise<Speech>; hear?: (f: Float32Array) => Promise<string> } = {};
export interface Speech { pcm: Float32Array; rate: number; /** mouth shapes over time, from the model's own phoneme durations */ visemes: { t: number; d: number; open: number; wide: number }[] }

let tts: Promise<{ tok: any; model: any }> | undefined; const styles = new Map<string, Float32Array>();
const loadTts = () => tts ??= (async () => ({ tok: await AutoTokenizer.from_pretrained(KOKORO), model: await StyleTextToSpeech2Model.from_pretrained(KOKORO, { dtype: 'q8', device: 'cpu' }) }))().catch(e => { tts = undefined; throw e; });
async function style(id: string) {
  if (!VOICES.some(v => v.id === id)) id = 'af_heart'; if (styles.has(id)) return styles.get(id)!;
  const f = path.join(cfg.models, 'onnx', 'voices', id + '.bin');
  if (!fs.existsSync(f)) { const r = await fetch(`https://huggingface.co/${KOKORO}/resolve/main/voices/${id}.bin`); if (!r.ok) throw new Error('Could not download that voice.'); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(await r.arrayBuffer())); }
  const b = fs.readFileSync(f), a = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); styles.set(id, a); return a;
}
const PUNCT = /([;:,.!?…—"“”()]+\s*)/;
export function normalize(t: string) {
  return t.replace(/\*[^*]*\*|\[[^\]]*\]/g, ' ').replace(/[‘’]/g, "'").replace(/[*_#`~]/g, '').replace(/\bDr\./g, 'Doctor').replace(/\bMr\./g, 'Mister').replace(/\bMrs\./g, 'Missus').replace(/--+/g, '—').replace(/\.{3,}/g, '…').replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ' ').trim();
}
async function phonemes(text: string, british: boolean) {
  const parts = normalize(text).split(PUNCT).filter(Boolean); let out = '';
  for (const p of parts) out += PUNCT.test(p) ? p.trim().replace('“', '"').replace('”', '"') + ' ' : (await espeak(p, british ? 'en' : 'en-us')).join(' ');
  let s = out.replace(/kəkˈoːɹoʊ/g, 'kˈoʊkəɹoʊ').replace(/ʲ/g, 'j').replace(/r/g, 'ɹ').replace(/x/g, 'k').replace(/ɬ/g, 'l').replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, ' ').replace(/ z(?=[;:,.!?…—"() ]|$)/g, 'z').replace(/\s+([;:,.!?…—])/g, '$1');
  if (!british) s = s.replace(/(?<=nˈaɪn)ti(?!ː)/g, 'di');
  return s.trim();
}
const shape = (c: string): [number, number] => 'aɑæʌɐ'.includes(c) ? [1, .5] : 'ɔɒoO'.includes(c) ? [.8, .15] : 'uʊwW'.includes(c) ? [.4, 0] : 'eɛəɜɚA'.includes(c) ? [.6, .7] : 'iɪI'.includes(c) ? [.35, 1] : 'mbp'.includes(c) ? [0, .4] : 'fv'.includes(c) ? [.1, .5] : 'lnɹtdszθðʃʒkɡŋjh'.includes(c) ? [.25, .5] : [0, .4];
/** Split long lines at sentence ends: Kokoro sounds best, and stays inside its token limit, a sentence or two at a time. */
export function sentences(t: string, max = 260) { const s = t.match(/[^.!?…]+[.!?…]*["”']?\s*/g) ?? [t]; const o: string[] = []; for (const x of s) { if (o.length && (o[o.length - 1] + x).length < max) o[o.length - 1] += x; else o.push(x); } return o.map(x => x.trim()).filter(Boolean); }
export async function speak(text: string, voice: string, speed = 1): Promise<Speech> {
  if (seam.speak) return seam.speak(text, voice, speed);
  const { tok, model } = await loadTts(), st = await style(voice), chunks: Float32Array[] = [], visemes: Speech['visemes'] = []; let t = 0;
  for (const s of sentences(text)) {
    const ph = await phonemes(s, voice[0] === 'b'); if (!ph) continue;
    const { input_ids } = tok(ph, { truncation: true }); const n = Math.min(Math.max(input_ids.dims.at(-1) - 2, 0), 509);
    const r = await model({ input_ids, style: new Tensor('float32', st.slice(n * 256, n * 256 + 256), [1, 256]), speed: new Tensor('float32', [Math.min(1.5, Math.max(.6, speed))], [1]) });
    const w = r.waveform.data as Float32Array; chunks.push(Float32Array.from(w));
    if (r.durations) { const d = Array.from(r.durations.data as any, Number), sum = d.reduce((a, b) => a + b, 0) || 1, k = w.length / RATE / sum; let at = t; const chars = [' ', ...ph, ' ']; d.forEach((x, i) => { const [open, wide] = shape(chars[i] ?? ' '); visemes.push({ t: at, d: x * k, open, wide }); at += x * k; }); }
    t += w.length / RATE;
  }
  const total = chunks.reduce((a, c) => a + c.length, 0), pcm = new Float32Array(total); let o = 0; for (const c of chunks) { pcm.set(c, o); o += c.length; }
  if (!total) throw new Error('There was nothing to say.'); return { pcm, rate: RATE, visemes };
}
export function wav(pcm: Float32Array, rate = RATE, ch = 1): Buffer {
  const b = Buffer.alloc(44 + pcm.length * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + pcm.length * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(ch, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * ch * 2, 28); b.writeUInt16LE(ch * 2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(pcm.length * 2, 40);
  for (let i = 0; i < pcm.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, pcm[i])) * 32767), 44 + i * 2); return b;
}
export async function decode(file: string, rate = 16000): Promise<Float32Array> { const { out } = await ff(['-i', file, '-ac', '1', '-ar', String(rate), '-f', 'f32le', 'pipe:1']); return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3))); }
let asr: Promise<any> | undefined;
export async function hear(file: string, timestamps = false): Promise<{ text: string; chunks?: { timestamp: [number, number]; text: string }[] }> {
  const a = await decode(file); if (seam.hear) return { text: await seam.hear(a) };
  const p = await (asr ??= pipeline('automatic-speech-recognition', 'onnx-community/whisper-base', { dtype: { encoder_model: 'fp32', decoder_model_merged: 'q8' } as any, device: 'cpu' }).catch(e => { asr = undefined; throw e; }));
  const r = await p(a, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: timestamps }); return { text: String(r.text).trim().replace(/^\[.*\]$|^\(.*\)$/, ''), chunks: r.chunks };
}
