import { spawn, type ChildProcess } from 'node:child_process'; import crypto from 'node:crypto'; import net from 'node:net'; import fs from 'node:fs'; import { z } from 'zod';
import { enginePath, engineEnv, modelPath, hasModel } from './install.ts'; import { getSetting, setSetting } from '../db.ts'; import { signingKey } from '../config.ts';
export interface Msg { role: 'system' | 'user' | 'assistant'; content: string }
export interface Opts { temperature?: number; max?: number; signal?: AbortSignal; onToken?: (t: string) => void; seed?: number }
let proc: ChildProcess | undefined, base = '', key = '', starting: Promise<void> | undefined;
/** Test seam: replaces the model so agent logic can be tested deterministically. Never set in production code. */
export const seam: { chat?: (m: Msg[], schema?: any) => Promise<string> | string } = {};

export interface LlmSettings { mode: 'local' | 'endpoint'; url?: string; model?: string; key?: string }
const seal = (s: string) => { const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', signingKey(), iv); const d = Buffer.concat([c.update(s, 'utf8'), c.final()]); return Buffer.concat([iv, c.getAuthTag(), d]).toString('base64'); };
const unseal = (s: string) => { const b = Buffer.from(s, 'base64'), c = crypto.createDecipheriv('aes-256-gcm', signingKey(), b.subarray(0, 12)); c.setAuthTag(b.subarray(12, 28)); return Buffer.concat([c.update(b.subarray(28)), c.final()]).toString('utf8'); };
export const llmSettings = () => getSetting<LlmSettings>('llm', { mode: 'local' });
export const saveLlm = (s: LlmSettings) => { const old = llmSettings(); setSetting('llm', { ...s, key: s.key ? seal(s.key) : s.mode === 'endpoint' && s.url === old.url ? old.key : undefined }); };
export const llmReady = () => !!seam.chat || llmSettings().mode === 'endpoint' || (!!enginePath('llama') && (own ? fs.existsSync(own) : !!writer()));
/** The senior model when it's installed, otherwise the standard one. */
const writer = () => ['llm-plus', 'llm'].find(hasModel);
/** Advanced: run any GGUF model file in place of ours. If it’s missing we stop, never swap in another model quietly. */
const own = process.env.WL_LLM_FILE;
const weights = () => { if (own) { if (!fs.existsSync(own)) throw new Error('The writing model in WL_LLM_FILE isn’t there.'); return own; } const m = writer(); return m && modelPath(m); };

const freePort = () => new Promise<number>((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const p = (s.address() as net.AddressInfo).port; s.close(() => ok(p)); }); });
async function start() {
  if (proc && proc.exitCode === null && base) return;
  return starting ??= (async () => {
    const exe = enginePath('llama'); const m = weights(); if (!exe || !m) throw new Error('The writers’ room isn’t installed yet. Add it in Settings.');
    const port = await freePort(); key = crypto.randomBytes(18).toString('hex');
    const p = spawn(exe, ['-m', m, '--host', '127.0.0.1', '--port', String(port), '-c', '24576', '--parallel', '2', '-ngl', '99', '--jinja', '--no-webui'], { env: { ...engineEnv(exe), LLAMA_API_KEY: key }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
    let log = ''; p.stderr!.on('data', d => log = (log + d).slice(-3000)); proc = p; p.on('exit', () => { if (proc === p) { proc = undefined; base = ''; } });
    for (let i = 0; i < 480; i++) { if (p.exitCode !== null) throw new Error('The language model stopped while starting: ' + log.split('\n').slice(-3).join(' ')); try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) { base = `http://127.0.0.1:${port}`; return; } } catch { } await new Promise(r => setTimeout(r, 250)); }
    p.kill(); throw new Error('The language model took too long to start.');
  })().finally(() => starting = undefined);
}
export const stopLlm = () => { proc?.kill(); proc = undefined; base = ''; };
// However we finish, take the model with us. Left behind, it holds gigabytes of memory.
process.on('exit', () => proc?.kill());

async function call(messages: Msg[], o: Opts, schema?: any): Promise<string> {
  if (seam.chat) { const r = await seam.chat(messages, schema); o.onToken?.(r); return r; }
  const s = llmSettings(); let url: string, auth: string | undefined, model = 'local';
  if (s.mode === 'endpoint') { url = s.url!.replace(/\/+$/, ''); auth = s.key ? unseal(s.key) : undefined; model = s.model || 'default'; } else { await start(); url = base + '/v1'; auth = key; }
  const stream = !!o.onToken;
  const body: any = { model, messages, temperature: o.temperature ?? .8, top_p: .95, max_tokens: o.max ?? 1200, stream };
  if (s.mode === 'local') { body.chat_template_kwargs = { enable_thinking: false }; body.presence_penalty = schema ? 0 : .4; if (o.seed != null) body.seed = o.seed; }
  if (schema) body.response_format = { type: 'json_schema', json_schema: { name: 'result', strict: true, schema } };
  const r = await fetch(url + '/chat/completions', { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', ...(auth ? { authorization: 'Bearer ' + auth } : {}) }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`The language model returned ${r.status}: ${(await r.text()).slice(0, 200)}`);
  if (!stream) { const j: any = await r.json(); const c = j.choices?.[0]; if (schema && c?.finish_reason === 'length') throw new Error('The answer ran past its length limit.'); return strip(c?.message?.content ?? ''); }
  let buf = '', out = ''; const dec = new TextDecoder();
  for await (const ch of r.body as any) { buf += dec.decode(ch, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l.startsWith('data:') || l.endsWith('[DONE]')) continue; const t = JSON.parse(l.slice(5)).choices?.[0]?.delta?.content; if (t) { out += t; o.onToken!(t); } } }
  return strip(out);
}
const strip = (s: string) => s.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
export const chat = (messages: Msg[], o: Opts = {}) => call(messages, o);
/** The schema only constrains the output; the model never reads it. So the notes on each field are spelled out in the message. */
export function guide(js: any, pad = ''): string {
  if (js?.type === 'array') return guide(js.items, pad);
  return Object.entries(js?.properties ?? {}).map(([k, v]: [string, any]) => { const inner = guide(v, pad + '  '), l = v.enum ?? v.items?.enum, note = [v.description, l && l.length <= 14 ? `one of: ${l.join(', ')}` : '', v.maxLength && v.maxLength < 400 ? `at most ${Math.floor(v.maxLength / 7)} words` : ''].filter(Boolean).join('; '); return note || inner ? `${pad}- ${k}${note ? `: ${note}` : ''}${inner ? '\n' + inner : ''}` : ''; }).filter(Boolean).join('\n');
}
/** Ask for data. The schema constrains decoding locally, and zod re-checks it, so agents never act on malformed output. */
export async function ask<T extends z.ZodType>(schema: T, messages: Msg[], o: Opts = {}): Promise<z.infer<T>> {
  const js: any = z.toJSONSchema(schema); delete js.$schema; let err: any;
  const g = guide(js), last = messages.at(-1)!; if (g) messages = [...messages.slice(0, -1), { ...last, content: `${last.content}\n\nAnswer as JSON with these fields:\n${g}` }];
  for (let i = 0; i < 3; i++) {
    try { const t = await call(i ? [...messages, { role: 'user', content: `Your last answer was not usable (${String(err?.message).slice(0, 200)}). Answer again, complete and shorter.` }] : messages, { ...o, max: o.max ?? 2500, temperature: (o.temperature ?? .7) }, js); return schema.parse(JSON.parse(t.replace(/^```(?:json)?|```$/g, '').trim())); }
    catch (e: any) { if (o.signal?.aborted || /isn’t installed|ECONNREFUSED|stopped while/.test(e.message)) throw e; err = e; }
  }
  throw new Error('The writer could not produce a usable answer: ' + String(err?.message).slice(0, 300));
}
