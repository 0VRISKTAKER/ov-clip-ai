import { hub } from './ai/hub.ts';
/** Your own voice, only with proof of consent: the speaker reads a sentence generated for this recording, and we listen for those exact words. */
import path from 'node:path'; import crypto from 'node:crypto'; import { cfg } from './config.ts'; import { one, insert, uid, now, run } from './db.ts'; import { fail } from './auth.ts'; import { hear, decode, type Speech } from './ai/speech.ts'; import { addFile, assetPath } from './assets.ts'; import { wordMatch } from './production/agents.ts';
const A = ['copper', 'velvet', 'northern', 'paper', 'marble', 'winter', 'amber', 'quiet'], B = ['lantern', 'harbor', 'orchard', 'violin', 'window', 'market', 'river', 'engine'], C = ['Tuesday', 'Thursday', 'Saturday', 'Monday'];
const pend = new Map<string, { text: string; exp: number }>(); const pick = <T>(a: T[]) => a[crypto.randomInt(a.length)];
export function consentPhrase(user: string, name: string) { const text = `My name is ${name.replace(/[^\p{L} '-]/gu, '').slice(0, 40) || 'the person speaking'}. This is my own voice, and I agree to let Wunderlark make speech with it. Today's words are ${pick(A)} ${pick(B)}, ${pick(C)}, ${crypto.randomInt(11, 99)}.`; pend.set(user, { text, exp: now() + 15 * 6e4 }); return text; }
export async function enroll(user: string, name: string, file: string, ext: string) {
  const p = pend.get(user); if (!p || p.exp < now()) fail(400, 'That sentence has expired. Get a new one.', 'expired'); const { text } = await hear(file), key = p!.text.split('words are ')[1], num = (s: string) => s.replace(/\d+/g, '');
  const whole = wordMatch(num(p!.text), num(text)), code = wordMatch(num(key), num(text)); if (whole < .7 || code < .66) fail(422, `That didn’t match the sentence. We heard: “${text.slice(0, 160)}”. Try somewhere quieter.`, 'consent_mismatch');
  const a = await addFile(user, file, { ext, source: 'uploaded', kind: 'voice', title: `${name}, voice sample` }); if ((a.duration ?? 0) < 5) fail(422, 'That recording is too short.', 'short'); pend.delete(user); const id = uid(); insert('voices', { id, owner_id: user, name: name.slice(0, 50), sample_asset: a.id, consent_phrase: p!.text, heard: text, match: whole, created_at: now() }); return { id, name, match: whole };
}
let cb: Promise<any> | undefined;
export async function speakOwn(id: string, text: string): Promise<Speech> {
  const v = one('SELECT * FROM voices WHERE id=?', id); if (!v) throw new Error('That voice was deleted by its owner.');
  const { ChatterboxModel, AutoProcessor, Tensor } = await hub() as any; const repo = 'onnx-community/chatterbox-ONNX';
  const { m, p } = await (cb ??= (async () => ({ p: await AutoProcessor.from_pretrained(repo), m: await ChatterboxModel.from_pretrained(repo, { device: 'cpu', dtype: { embed_tokens: 'fp32', speech_encoder: 'fp32', language_model: 'q4', conditional_decoder: 'fp32' } }) }))().catch(e => { cb = undefined; throw e; }));
  const pcm = await decode(assetPath(v.sample_asset), 24000), out = await m.generate({ ...await p(text, pcm.slice(0, 24000 * 12)), exaggeration: .5, max_new_tokens: 1000 }); const w = Float32Array.from((out.waveform ?? out).data); const vis: Speech['visemes'] = []; const F = 600; for (let i = 0; i < w.length; i += F) { let e = 0; for (let j = i; j < Math.min(w.length, i + F); j++) e += w[j] ** 2; vis.push({ t: i / 24000, d: F / 24000, open: Math.min(1, Math.sqrt(e / F) * 7), wide: .5 }); }
  return { pcm: w, rate: 24000, visemes: vis }; // loudness-driven mouth shapes: this model doesn't report phoneme timing
}
export const dropVoice = (id: string, user: string) => { run('DELETE FROM voices WHERE id=? AND owner_id=?', id, user); run("UPDATE characters SET voice='af_heart' WHERE voice=?", 'own:' + id); };
