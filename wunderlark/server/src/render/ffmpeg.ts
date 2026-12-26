import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
let bin: string | undefined;
export function ffmpegPath() {
  if (bin) return bin;
  const ext = process.platform === 'win32' ? '.exe' : '';
  const c = [process.env.WL_FFMPEG, process.env.WL_RESOURCES && path.join(process.env.WL_RESOURCES, 'ffmpeg' + ext)];
  try { c.push(createRequire(import.meta.url)('ffmpeg-static')); } catch { /* not bundled */ }
  bin = c.find(p => p && fs.existsSync(p)) || 'ffmpeg'; return bin;
}
export function ff(args: string[], o: { signal?: AbortSignal; input?: Buffer; onTime?: (sec: number) => void; stdout?: boolean } = {}): Promise<{ out: Buffer; log: string }> {
  return new Promise((ok, no) => {
    const p = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', '-y', ...args].filter(a => !(o.input && a === '-nostdin')), { signal: o.signal, windowsHide: true, stdio: [o.input ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = []; let log = '';
    p.stdout!.on('data', d => out.push(d));
    p.stderr!.on('data', d => { const s = String(d); log = (log + s).slice(-20000); const m = s.match(/time=(\d+):(\d+):([\d.]+)/); if (m && o.onTime) o.onTime(+m[1] * 3600 + +m[2] * 60 + +m[3]); });
    if (o.input) { p.stdin!.on('error', () => { }); p.stdin!.end(o.input); }
    p.on('error', no); p.on('close', c => c === 0 ? ok({ out: Buffer.concat(out), log }) : no(new Error(`ffmpeg failed (${c}): ${log.split('\n').filter(l => /error|invalid|no such|unable/i.test(l)).slice(-3).join(' ').slice(0, 400) || log.slice(-300)}`)));
  });
}
export interface Info { width?: number; height?: number; duration?: number; fps?: number; hasAudio?: boolean }
/** ffmpeg-static has no ffprobe, so read the stream summary from ffmpeg itself. */
export async function probe(file: string): Promise<Info> {
  const log = await new Promise<string>((ok, no) => { const p = spawn(ffmpegPath(), ['-hide_banner', '-i', file], { windowsHide: true }); let s = ''; p.stderr.on('data', d => s += d); p.on('error', no); p.on('close', () => ok(s)); });
  const r: Info = {}; const d = log.match(/Duration: (\d+):(\d+):([\d.]+)/); if (d) r.duration = +d[1] * 3600 + +d[2] * 60 + +d[3];
  const v = log.split('\n').find(l => /Stream.*Video/.test(l)); if (v) { const m = v.match(/ (\d{2,5})x(\d{2,5})/); if (m) { r.width = +m[1]; r.height = +m[2]; } const f = v.match(/([\d.]+) fps/); if (f) r.fps = +f[1]; if (/rotation of -?90/.test(log)) [r.width, r.height] = [r.height, r.width]; }
  r.hasAudio = /Stream.*Audio/.test(log);
  if (!v && !r.hasAudio) throw new Error('Not a readable media file');
  if (/png_pipe|image2|jpeg_pipe|webp_pipe/.test(log)) delete r.duration; return r;
}
