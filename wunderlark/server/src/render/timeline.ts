import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process'; import { z } from 'zod';
import { cfg } from '../config.ts'; import { getAsset, assetPath } from '../assets.ts'; import { ffmpegPath, ff } from './ffmpeg.ts'; import { uid } from '../db.ts';
const num = (a: number, b: number, d: number) => z.number().min(a).max(b).default(d);
export const TRANSITIONS = ['cut', 'dissolve', 'fadeblack', 'fadewhite', 'wipeleft', 'wiperight', 'slideleft', 'slideup', 'circleopen', 'smoothleft', 'radial', 'pixelize', 'hblur'] as const;
export const LOOKS: Record<string, string> = { none: '', film: "curves=all='0/0.03 0.25/0.22 0.75/0.8 1/0.97',colorbalance=rs=.03:bs=-.03:bh=-.04:rh=.03", noir: "hue=s=0,curves=all='0/0 0.3/0.18 0.7/0.8 1/1'", dawn: 'colorbalance=rs=.05:gs=.01:bs=-.06:rh=.07:bh=-.07,eq=saturation=1.08', midnight: 'colorbalance=rs=-.06:bs=.09:rm=-.03:bm=.05,eq=saturation=.88:gamma=.96', bleach: "eq=saturation=.55:contrast=1.18", candy: 'eq=saturation=1.35:contrast=1.04:gamma=1.04' };
export const Clip = z.object({ id: z.string().max(40), asset: z.string().max(40).optional(), start: z.number().min(0).max(36000), dur: z.number().min(.04).max(7200), in: num(0, 36000, 0), speed: num(.25, 4, 1), vol: num(0, 3, 1), fadeIn: num(0, 20, 0), fadeOut: num(0, 20, 0),
  transition: z.object({ type: z.enum(TRANSITIONS), dur: num(0, 3, .5) }).optional(), color: z.object({ brightness: num(-.5, .5, 0), contrast: num(.3, 2, 1), saturation: num(0, 3, 1), temperature: num(-1, 1, 0) }).partial().optional(),
  move: z.enum(['none', 'push', 'pull', 'left', 'right', 'up', 'down', 'handheld']).optional(), fx: z.array(z.enum(['vignette', 'grain', 'blur', 'sharpen', 'mirror', 'glow'])).max(6).optional(), text: z.string().max(400).optional(), style: z.enum(['clean', 'bold', 'subtitle', 'title']).optional(), label: z.string().max(200).optional(), shot: z.string().max(40).optional() });
export const Track = z.object({ id: z.string().max(40), kind: z.enum(['video', 'audio', 'caption']), name: z.string().max(60), clips: z.array(Clip).max(600), mute: z.boolean().default(false), vol: num(0, 3, 1), role: z.enum(['dialogue', 'music', 'effects', 'picture', 'overlay', 'captions']).optional() });
export const Timeline = z.object({ w: z.number().int().min(128).max(3840), h: z.number().int().min(128).max(3840), fps: z.number().min(8).max(60), look: z.string().max(20).default('none'), tracks: z.array(Track).min(1).max(24) });
export type Timeline = z.infer<typeof Timeline>; export type Clip = z.infer<typeof Clip>;
export const duration = (t: Timeline) => Math.max(0, ...t.tracks.flatMap(k => k.clips.map(c => c.start + c.dur)));
export const PRESETS: Record<string, { name: string; h: number; crf: number; fps?: number }> = { draft: { name: 'Quick preview', h: 360, crf: 28 }, hd: { name: 'HD 720p', h: 720, crf: 20 }, fullhd: { name: 'Full HD 1080p', h: 1080, crf: 19 }, uhd: { name: '4K', h: 2160, crf: 19 } };
/** The preset sets the short edge, so vertical video exports at 1080x1920 rather than 608x1080. */
export function exportSize(t: { w: number; h: number }, preset: string) { const s = PRESETS[preset]?.h ?? 720, k = s / Math.min(t.w, t.h), e = (x: number) => Math.round(x * k / 2) * 2; return { w: e(t.w), h: e(t.h) }; }

function segFilter(c: Clip, still: boolean, W: number, H: number, fps: number, dur: number, look: string) {
  const f: string[] = [], n = Math.max(1, Math.round(dur * fps));
  if (still || (c.move && c.move !== 'none')) {
    const mv = c.move ?? 'push', S = 2, p = `on/${n}`; // supersample so slow moves don't shimmer
    f.push(`scale=${W * S}:${H * S}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W * S}:${H * S}`);
    const e = `(1-cos(PI*${p}))/2`; // ease in and out, like a dolly
    const zoom = mv === 'push' ? `1+.12*${e}` : mv === 'pull' ? `1.12-.12*${e}` : mv === 'none' ? '1' : mv === 'handheld' ? '1.05' : '1.12';
    const cx = '(iw-iw/zoom)/2', cy = '(ih-ih/zoom)/2', x = mv === 'left' ? `(iw-iw/zoom)*(1-${e})` : mv === 'right' ? `(iw-iw/zoom)*${e}` : mv === 'handheld' ? `${cx}+iw*.008*sin(on/19)+iw*.004*sin(on/7)` : cx, y = mv === 'up' ? `(ih-ih/zoom)*(1-${e})` : mv === 'down' ? `(ih-ih/zoom)*${e}` : mv === 'handheld' ? `${cy}+ih*.009*sin(on/23)+ih*.004*cos(on/9)` : cy;
    if (!still) f.unshift(`setpts=(PTS-STARTPTS)/${c.speed},fps=${fps}`);
    f.push(`zoompan=z='${zoom}':x='${x}':y='${y}':d=${still ? n : 1}:s=${W}x${H}:fps=${fps}`);
  } else f.push(`setpts=(PTS-STARTPTS)/${c.speed}`, `fps=${fps}`, `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${W}:${H}`);
  if (!still) f.push(`tpad=stop_mode=clone:stop_duration=${dur}`);
  const q = c.color; if (q && (q.brightness || q.contrast || q.saturation != null)) f.push(`eq=brightness=${q.brightness ?? 0}:contrast=${q.contrast ?? 1}:saturation=${q.saturation ?? 1}`);
  if (q?.temperature) f.push(`colorbalance=rm=${(q.temperature * .25).toFixed(3)}:bm=${(-q.temperature * .25).toFixed(3)}`);
  if (LOOKS[look]) f.push(LOOKS[look]);
  for (const x of c.fx ?? []) f.push({ vignette: 'vignette=PI/4.5', grain: 'noise=alls=9:allf=t', blur: 'gblur=sigma=8', sharpen: 'unsharp=5:5:.8', mirror: 'hflip', glow: 'gblur=sigma=1.2,eq=brightness=.03:saturation=1.1' }[x]);
  if (c.fadeIn) f.push(`fade=t=in:d=${c.fadeIn}`); if (c.fadeOut) f.push(`fade=t=out:st=${Math.max(0, dur - c.fadeOut)}:d=${c.fadeOut}`);
  f.push('setsar=1', 'format=yuv420p', `trim=duration=${dur}`, 'setpts=PTS-STARTPTS'); return f.join(',');
}
const cacheDir = () => { const d = path.join(cfg.home, 'segments'); fs.mkdirSync(d, { recursive: true }); return d; };
/** Each clip becomes a cached segment, so re-rendering after one change only re-encodes that clip. */
async function segment(c: Clip, W: number, H: number, fps: number, dur: number, look: string, signal?: AbortSignal) {
  const a = getAsset(c.asset); const key = crypto.createHash('sha1').update(JSON.stringify([a?.id, c.in, c.speed, c.move, c.color, c.fx, c.fadeIn, c.fadeOut, W, H, fps, dur, look, 4])).digest('hex'), f = path.join(cacheDir(), key + '.mp4');
  if (fs.existsSync(f)) { const n = new Date(); fs.utimesSync(f, n, n); return f; }
  const tmp = f + '.' + uid() + '.mp4', enc = ['-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-r', String(fps), '-video_track_timescale', '90000', tmp];
  if (!a) await ff(['-f', 'lavfi', '-i', `color=black:s=${W}x${H}:r=${fps}:d=${dur}`, '-vf', 'format=yuv420p', ...enc], { signal });
  else { const still = a.kind === 'image'; await ff([...(still ? [] : ['-ss', String(c.in)]), '-i', assetPath(a), '-vf', segFilter(c, still, W, H, fps, dur, look), ...enc], { signal }); }
  fs.renameSync(tmp, f); return f;
}
export function trimCache(maxBytes = 4 * 2 ** 30) { const d = cacheDir(), l = fs.readdirSync(d).map(f => ({ f: path.join(d, f), s: fs.statSync(path.join(d, f)) })).sort((a, b) => b.s.mtimeMs - a.s.mtimeMs); let n = 0; for (const x of l) if ((n += x.s.size) > maxBytes) fs.rmSync(x.f, { force: true }); }

const ts = (s: number) => { const c = Math.round(s * 100); return `${Math.floor(c / 360000)}:${String(Math.floor(c / 6000) % 60).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };
export function ass(t: Timeline, W: number, H: number) {
  const u = Math.min(W, H), sz = (k: number) => Math.round(u * k), F = 'Hanken Grotesk', D = 'Bricolage Grotesque';
  const st = (n: string, font: string, size: number, bold: number, outline: number, align: number, mv: number, back = '&H00111315') => `Style: ${n},${font},${size},&H00FFFFFF,&H00FFFFFF,${back},&H99000000,${bold},0,0,0,100,100,0,0,1,${outline},0,${align},${sz(.08)},${sz(.08)},${mv},1`;
  const ev = t.tracks.filter(k => k.kind === 'caption' && !k.mute).flatMap(k => k.clips).filter(c => c.text?.trim()).map(c => `Dialogue: 0,${ts(c.start)},${ts(c.start + c.dur)},${c.style ?? 'subtitle'},,0,0,0,,{\\fad(${Math.round((c.fadeIn || .08) * 1000)},${Math.round((c.fadeOut || .08) * 1000)})}${c.text!.replace(/[{}\\]/g, '').replace(/\n/g, '\\N')}`);
  return ev.length ? `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n${st('subtitle', F, sz(.052), 0, sz(.004), 2, sz(H > W ? .22 : .07))}\n${st('clean', F, sz(.058), 0, sz(.003), 2, sz(.1))}\n${st('bold', D, sz(.085), -1, sz(.007), 2, sz(H > W ? .3 : .12))}\n${st('title', D, sz(.12), -1, 0, 5, 0)}\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${ev.join('\n')}\n` : null;
}
export function srt(t: Timeline) { const f = (s: number) => { const m = Math.round(s * 1000); return `${String(Math.floor(m / 36e5)).padStart(2, '0')}:${String(Math.floor(m / 6e4) % 60).padStart(2, '0')}:${String(Math.floor(m / 1e3) % 60).padStart(2, '0')},${String(m % 1000).padStart(3, '0')}`; }; return t.tracks.filter(k => k.kind === 'caption' && !k.mute).flatMap(k => k.clips).filter(c => c.text && c.style !== 'title').sort((a, b) => a.start - b.start).map((c, i) => `${i + 1}\n${f(c.start)} --> ${f(c.start + c.dur)}\n${c.text}\n`).join('\n'); }
export const fontsDir = () => process.env.WL_FONTS ?? [path.resolve(import.meta.dirname, '../../../brand/fonts'), path.resolve(import.meta.dirname, 'fonts')].find(d => fs.existsSync(d)) ?? '.';

export async function render(tl: Timeline, o: { preset?: string; signal?: AbortSignal; on?: (p: number, note: string) => void; title?: string } = {}): Promise<string> {
  const t = Timeline.parse(tl), P = PRESETS[o.preset ?? 'hd'] ?? PRESETS.hd, { w: W, h: H } = exportSize(t, o.preset ?? 'hd'), fps = t.fps, total = duration(t); if (total <= 0) throw new Error('There’s nothing on the timeline yet.');
  const dir = path.join(cfg.tmp, 'r-' + uid()); fs.mkdirSync(dir); const out = path.join(cfg.tmp, uid() + '.mp4');
  try {
    const vids = t.tracks.filter(k => k.kind === 'video' && !k.mute), main = [...(vids[0]?.clips ?? [])].sort((a, b) => a.start - b.start), inputs: string[] = [], F: string[] = []; let ni = 0; const inp = (...a: string[]) => { inputs.push(...a); return ni++; };
    const nseg = main.length + vids.slice(1).reduce((a, k) => a + k.clips.length, 0); let ds = 0; const seg = async (c: Clip, d: number) => { const s = await segment(c, W, H, fps, d, t.look, o.signal); o.on?.(.05 + .5 * ++ds / Math.max(1, nseg), 'Cutting picture'); return s; };
    // Main track: transitions overlap the outgoing clip's tail, gaps become black, and everything stays on its timeline position.
    let cur = '', at = 0, k = 0; const join = (lab: string, len: number, tr?: { type: string; dur: number }) => { if (!cur) { cur = lab; at = len; return; } const nx = `[m${k++}]`; if (tr) { F.push(`${cur}${lab}xfade=transition=${tr.type === 'dissolve' ? 'fade' : tr.type}:duration=${tr.dur}:offset=${Math.max(0, at - tr.dur).toFixed(4)}${nx}`); at += len - tr.dur; } else { F.push(`${cur}${lab}concat=n=2:v=1:a=0,settb=1/90000,fps=${fps}${nx}`); at += len; } cur = nx; };
    const norm = (i: number) => { F.push(`[${i}:v]settb=1/90000,setpts=PTS-STARTPTS,fps=${fps}[v${i}]`); return `[v${i}]`; };
    for (const [i, c] of main.entries()) {
      if (c.start - at > 1.5 / fps) { const g = c.start - at; join(norm(inp('-i', await segment({ ...c, asset: undefined } as Clip, W, H, fps, +g.toFixed(3), 'none', o.signal))), g); }
      const prev = main[i - 1], tr = c.transition && c.transition.type !== 'cut' && prev && Math.abs(prev.start + prev.dur - c.start) < .1 ? { type: c.transition.type, dur: Math.min(c.transition.dur, c.dur * .45, prev.dur * .45) } : undefined;
      const over = tr && tr.dur > .05 ? tr.dur : 0; // extend the incoming clip backwards under the transition
      const d = +(c.dur + over).toFixed(3); join(norm(inp('-i', await seg({ ...c, in: Math.max(0, c.in - over * c.speed) }, d))), d, over ? tr : undefined);
    }
    if (total - at > .04 || !cur) { const g = +(total - at).toFixed(3); join(norm(inp('-i', await segment({ id: 'x', start: 0, dur: g, in: 0, speed: 1 } as Clip, W, H, fps, g, 'none', o.signal))), g); }
    for (const tk of vids.slice(1)) for (const c of tk.clips) { const i = inp('-i', await seg(c, c.dur)), nx = `[m${k++}]`; F.push(`[${i}:v]setpts=PTS-STARTPTS+${c.start}/TB[o${i}]`, `${cur}[o${i}]overlay=enable='between(t,${c.start},${c.start + c.dur})':eof_action=pass${nx}`); cur = nx; }
    const sub = ass(t, W, H); if (sub) { fs.writeFileSync(path.join(dir, 'c.ass'), sub); const fd = path.join(dir, 'fonts'); fs.cpSync(fontsDir(), fd, { recursive: true }); F.push(`${cur}subtitles=f=c.ass:fontsdir=fonts[vout]`); } else F.push(`${cur}null[vout]`);
    // Sound: buses by role, music ducks under dialogue, then loudness to the streaming norm.
    const bus: Record<string, string[]> = {}; const soundOf = async (c: Clip) => { const a = getAsset(c.asset); return !!a && a.kind !== 'image'; };
    for (const tk of t.tracks) if (tk.kind !== 'caption' && !tk.mute) for (const c of tk.clips) { if (c.vol * tk.vol <= 0 || !await soundOf(c)) continue; const a = getAsset(c.asset)!; if (a.kind === 'video' && !(await import('./ffmpeg.ts').then(m => m.probe(assetPath(a)))).hasAudio) continue;
      const i = inp('-ss', String(c.in), '-t', String(c.dur * c.speed), '-i', assetPath(a)), f = [`aresample=48000`, 'aformat=channel_layouts=stereo', c.speed !== 1 ? `atempo=${Math.max(.5, Math.min(2, c.speed))}` : '', `volume=${(c.vol * tk.vol).toFixed(3)}`, c.fadeIn ? `afade=t=in:d=${c.fadeIn}` : '', c.fadeOut ? `afade=t=out:st=${Math.max(0, c.dur - c.fadeOut)}:d=${c.fadeOut}` : '', `adelay=${Math.round(c.start * 1000)}:all=1`].filter(Boolean);
      F.push(`[${i}:a]${f.join(',')}[a${i}]`); (bus[tk.role === 'dialogue' || tk.role === 'music' ? tk.role : 'effects'] ??= []).push(`[a${i}]`); }
    const mix = (l: string[], n: string) => F.push(`${l.join('')}amix=inputs=${l.length}:normalize=0:duration=longest,apad,atrim=duration=${total.toFixed(3)}[${n}]`); const parts: string[] = [];
    if (bus.effects) { mix(bus.effects, 'fx'); parts.push('[fx]'); }
    if (bus.dialogue) { mix(bus.dialogue, 'dl'); if (bus.music) { F.push('[dl]asplit=2[dla][key]'); parts.push('[dla]'); mix(bus.music, 'mu'); F.push('[mu][key]sidechaincompress=threshold=.03:ratio=6:attack=60:release=700[mud]'); parts.push('[mud]'); } else parts.push('[dl]'); } else if (bus.music) { mix(bus.music, 'mu'); parts.push('[mu]'); }
    if (parts.length) F.push(`${parts.join('')}amix=inputs=${parts.length}:normalize=0,loudnorm=I=-15:TP=-1.5:LRA=11,aresample=48000[aout]`);
    fs.writeFileSync(path.join(dir, 'g.txt'), F.join(';\n'));
    const args = [...inputs, '-filter_complex_script', 'g.txt', '-map', '[vout]', ...(parts.length ? ['-map', '[aout]', '-c:a', 'aac', '-b:a', '192k'] : []), '-c:v', 'libx264', '-preset', o.preset === 'draft' ? 'ultrafast' : 'medium', '-crf', String(P.crf), '-pix_fmt', 'yuv420p', '-t', total.toFixed(3), '-movflags', '+faststart+use_metadata_tags', '-metadata', `title=${o.title ?? ''}`, '-metadata', 'comment=Contains AI-generated media. Made with Wunderlark.', '-metadata', 'digital_source_type=http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia', out];
    await new Promise<void>((ok, no) => { const p = spawn(ffmpegPath(), ['-hide_banner', '-nostdin', '-y', ...args], { cwd: dir, signal: o.signal, windowsHide: true }); let log = ''; p.stdout.resume(); p.stderr.on('data', d => { const s = String(d); log = (log + s).slice(-8000); const m = s.match(/time=(\d+):(\d+):([\d.]+)/); if (m) o.on?.(.55 + .44 * Math.min(1, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / total), 'Printing the film'); }); p.on('error', no); p.on('close', c => c === 0 ? ok() : no(new Error('Render failed: ' + log.split('\n').filter(l => /error|invalid|unable|no such/i.test(l)).slice(-3).join(' ').slice(0, 400)))); });
    return out;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); trimCache(); }
}
