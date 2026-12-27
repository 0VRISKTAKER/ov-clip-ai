import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync, spawn } from 'node:child_process'; import { Readable } from 'node:stream'; import { unzipSync } from 'fflate';
import { cfg } from '../config.ts'; import { MODELS, ENGINES, type Item, type Engine } from './catalog.ts'; import { getSetting, setSetting } from '../db.ts';
export type Pack = 'write' | 'senior' | 'picture' | 'motion';
const state = new Map<string, { done: number; total: number; status: string; error?: string }>();
export const modelPath = (id: string) => path.join(cfg.models, MODELS.find(m => m.id === id)!.file);
export const hasModel = (id: string) => { const m = MODELS.find(x => x.id === id)!; try { return fs.statSync(modelPath(id)).size === m.bytes; } catch { return false; } };
const exeName = (e: Engine) => e.exe + (process.platform === 'win32' ? '.exe' : '');
export function enginePath(id: 'llama' | 'sd'): string | null {
  const e = ENGINES.find(x => x.id === id)!;
  const stack = [path.join(cfg.engines, id)];
  while (stack.length) { const d = stack.pop()!; let list: fs.Dirent[] = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; } for (const f of list) { if (f.isDirectory()) stack.push(path.join(d, f.name)); else if (f.name === exeName(e)) return path.join(d, f.name); } }
  return null;
}
export const engineEnv = (exe: string) => ({ ...process.env, LD_LIBRARY_PATH: path.dirname(exe) });
export const ready = (p: Pack) => (p === 'write' || p === 'senior' ? !!enginePath('llama') : !!enginePath('sd')) && MODELS.filter(m => m.pack === p).every(m => hasModel(m.id));

async function download(id: string, url: string, dst: string, bytes: number, sha: string) {
  const part = dst + '.part'; const st = { done: 0, total: bytes, status: 'downloading' } as any; state.set(id, st);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  for (let attempt = 0; ; attempt++) {
    try {
      let have = fs.existsSync(part) ? fs.statSync(part).size : 0; if (have > bytes) { fs.rmSync(part); have = 0; }
      if (have < bytes) {
        const r = await fetch(url, { headers: have ? { range: `bytes=${have}-` } : {} });
        if (!r.ok || !r.body) throw new Error(`Download failed (${r.status})`);
        if (have && r.status !== 206) have = 0;
        const w = fs.createWriteStream(part, { flags: have ? 'a' : 'w' }); st.done = have;
        for await (const c of Readable.fromWeb(r.body as any)) { st.done += c.length; if (!w.write(c)) await new Promise(ok => w.once('drain', ok)); }
        await new Promise<void>((ok, no) => w.end((e: any) => e ? no(e) : ok()));
      }
      break;
    } catch (e: any) { if (attempt >= 4) { st.status = 'failed'; st.error = e.message; throw e; } await new Promise(r => setTimeout(r, 1500 * 2 ** attempt)); }
  }
  st.status = 'checking'; const h = crypto.createHash('sha256'); for await (const c of fs.createReadStream(part)) h.update(c);
  if (h.digest('hex') !== sha) { fs.rmSync(part); st.status = 'failed'; st.error = 'The download was damaged. Try again.'; throw new Error(st.error); }
  fs.renameSync(part, dst); st.status = 'ready'; st.done = bytes;
}
async function installEngine(e: Engine) {
  const builds = e.builds[`${process.platform}-${process.arch}`]; if (!builds) throw new Error(`No ${e.name} build for this computer yet.`);
  let last = '';
  for (const b of builds) {
    const dir = path.join(cfg.engines, e.id), zip = path.join(cfg.tmp, path.basename(new URL(b.url).pathname));
    await download(e.id, b.url, zip, b.bytes, b.sha256);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    if (zip.endsWith('.zip')) { for (const [n, d] of Object.entries(unzipSync(new Uint8Array(fs.readFileSync(zip))))) { const f = path.join(dir, n); if (!f.startsWith(dir + path.sep)) continue; if (n.endsWith('/')) fs.mkdirSync(f, { recursive: true }); else { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, d, { mode: 0o755 }); } } }
    else { const r = spawnSync('tar', ['xzf', zip, '-C', dir]); if (r.status !== 0) throw new Error('Could not unpack ' + e.name); }
    fs.rmSync(zip);
    const exe = enginePath(e.id); if (!exe) throw new Error(`${e.name} is missing its program file.`);
    // Prove it starts on this machine before trusting it; otherwise fall through to the CPU build.
    const t = spawnSync(exe, [e.id === 'llama' ? '--version' : '--help'], { env: engineEnv(exe), timeout: 30000, windowsHide: true });
    if (t.status === 0) { setSetting('engine.' + e.id, b.label); return; }
    last = String(t.stderr || t.error || '').slice(0, 200);
  }
  throw new Error(`${e.name} would not start here. ${last}`);
}
const running = new Map<Pack, Promise<void>>();
export function installPack(p: Pack) {
  if (!running.has(p)) running.set(p, (async () => {
    const want = MODELS.filter(m => m.pack === p && !hasModel(m.id)), need = want.reduce((a, m) => a + m.bytes, 0) + 2e9; fs.mkdirSync(cfg.models, { recursive: true }); const d = fs.statfsSync(cfg.models), free = d.bavail * d.bsize;
    if (want.length && free < need) { const error = `This needs ${Math.ceil(need / 1e9)} GB free and the disk has ${Math.floor(free / 1e9)} GB.`; for (const m of want) state.set(m.id, { done: 0, total: m.bytes, status: 'failed', error }); throw new Error(error); }
    for (const e of ENGINES) if ((p === 'write' || p === 'senior') === (e.id === 'llama') && !enginePath(e.id)) await installEngine(e).catch(err => { state.set(e.id, { done: 0, total: 0, status: 'failed', error: err.message }); throw err; });
    for (const m of MODELS.filter(m => m.pack === p)) if (!hasModel(m.id)) await download(m.id, m.url, modelPath(m.id), m.bytes, m.sha256);
  })().finally(() => running.delete(p)));
  return running.get(p)!;
}
export function packs() {
  const names: Record<Pack, [string, string]> = { write: ['Writers’ room', 'Characters, conversation, scripts'], senior: ['Senior writers', 'Better scripts. Best with 8 GB of graphics memory'], picture: ['Camera', 'Portraits, storyboards, posters'], motion: ['Motion', 'Moving shots from any frame'] };
  return (Object.keys(names) as Pack[]).map(p => {
    const items = [...ENGINES.filter(e => (p === 'write' || p === 'senior') === (e.id === 'llama') && p !== 'motion').map(e => ({ id: e.id, name: e.name, bytes: e.builds[`${process.platform}-${process.arch}`]?.[0].bytes ?? 0, license: e.license, ready: !!enginePath(e.id), build: getSetting('engine.' + e.id) })), ...MODELS.filter(m => m.pack === p).map(m => ({ id: m.id, name: m.name, bytes: m.bytes, license: m.license, ready: hasModel(m.id) }))].map(i => ({ ...i, ...(i.ready ? {} : { progress: state.get(i.id) }) }));
    return { id: p, title: names[p][0], what: names[p][1], ready: ready(p), installing: running.has(p), bytes: items.reduce((a, i) => a + i.bytes, 0), items };
  });
}
let dev: { name: string; gpu: boolean; vram?: number }[] | undefined;
export async function devices() {
  if (dev) return dev; const exe = enginePath('sd'); if (!exe) return [];
  const out = await new Promise<string>(ok => { const p = spawn(exe, ['--list-devices'], { env: engineEnv(exe), windowsHide: true }); let s = ''; p.stdout.on('data', d => s += d); p.stderr.on('data', d => s += d); p.on('error', () => ok('')); p.on('close', () => ok(s)); setTimeout(() => p.kill(), 20000).unref(); });
  return (dev = out.split('\n').filter(l => /vulkan|cuda|metal|rocm/i.test(l)).map(l => ({ name: l.trim(), gpu: true, vram: +(l.match(/([\d.]+)\s*(?:MiB|MB)/)?.[1] ?? 0) / 1024 || undefined })));
}
