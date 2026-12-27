/** Original score and sound effects, synthesised from scratch. No samples, no licences, no model needed. */
export const SR = 44100;
export type Mood = 'tender' | 'suspense' | 'wonder' | 'playful' | 'melancholy' | 'triumph' | 'dread' | 'cool';
export const MOODS: Mood[] = ['tender', 'suspense', 'wonder', 'playful', 'melancholy', 'triumph', 'dread', 'cool'];
export function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2;
export interface Stereo { l: Float32Array; r: Float32Array }
const buf = (s: number): Stereo => ({ l: new Float32Array(Math.ceil(s * SR)), r: new Float32Array(Math.ceil(s * SR)) });

interface Recipe { bpm: number; root: number; chords: number[][]; scale: number[]; pad: number; pluck: number; bass: number; pulse: number; drum: number; bright: number }
const M = [0, 4, 7], m = [0, 3, 7];
const ch = (r: number, q: number[], ...add: number[]) => [...q, ...add].map(x => x + r);
const RECIPES: Record<Mood, Recipe> = {
  tender: { bpm: 72, root: 53, chords: [ch(0, M, 14), ch(9, m), ch(5, M, 11), ch(7, M)], scale: [0, 2, 4, 7, 9], pad: .5, pluck: .8, bass: .4, pulse: 0, drum: 0, bright: .4 },
  suspense: { bpm: 96, root: 50, chords: [ch(0, m), ch(0, m, 8), ch(-2, M), ch(-4, M, 11)], scale: [0, 2, 3, 7, 8], pad: .5, pluck: .25, bass: .7, pulse: .7, drum: .25, bright: .25 },
  wonder: { bpm: 84, root: 55, chords: [ch(0, M, 14), ch(2, M), ch(5, M, 14), ch(0, M, 11)], scale: [0, 2, 4, 6, 7, 11], pad: .7, pluck: .7, bass: .4, pulse: .2, drum: .1, bright: .7 },
  playful: { bpm: 116, root: 60, chords: [ch(0, M), ch(9, m), ch(2, m), ch(7, M, 10)], scale: [0, 2, 4, 5, 7, 9], pad: .15, pluck: 1, bass: .6, pulse: .3, drum: .5, bright: .7 },
  melancholy: { bpm: 64, root: 52, chords: [ch(0, m, 14), ch(-4, M, 11), ch(3, M), ch(-2, M)], scale: [0, 2, 3, 7, 10], pad: .6, pluck: .65, bass: .35, pulse: 0, drum: 0, bright: .3 },
  triumph: { bpm: 108, root: 55, chords: [ch(0, M), ch(7, M), ch(9, m), ch(5, M)], scale: [0, 2, 4, 7, 9], pad: .7, pluck: .5, bass: .8, pulse: .6, drum: .8, bright: .7 },
  dread: { bpm: 56, root: 45, chords: [ch(0, [0, 7, 13]), ch(1, [0, 7]), ch(0, [0, 6, 12]), ch(-1, [0, 7])], scale: [0, 1, 6, 7], pad: .8, pluck: .12, bass: .9, pulse: .15, drum: .12, bright: .12 },
  cool: { bpm: 92, root: 50, chords: [ch(0, m, 10, 14), ch(5, m, 10), ch(-2, M, 11), ch(3, M, 11)], scale: [0, 3, 5, 7, 10], pad: .4, pluck: .5, bass: .9, pulse: .1, drum: .8, bright: .45 },
};
/** intensity(t) in 0..1 lets the picture lead the music: layers enter as the story tightens. */
export function score(mood: Mood, seconds: number, seed = 1, intensity: (t: number) => number = t => .45 + .4 * Math.sin(Math.PI * Math.min(1, t / seconds))): Stereo {
  const R = RECIPES[mood], o = buf(seconds), wet = buf(seconds), r = rng(seed), beat = 60 / R.bpm, bar = beat * 4, n = o.l.length;
  const add = (t: number, dur: number, pan: number, send: number, f: (x: number, i: number) => number) => { const s = Math.floor(t * SR), e = Math.min(n, s + Math.floor(dur * SR)); const L = Math.cos((pan + 1) * Math.PI / 4), Q = Math.sin((pan + 1) * Math.PI / 4); for (let i = Math.max(0, s); i < e; i++) { const v = f((i - s) / SR, i - s); o.l[i] += v * L; o.r[i] += v * Q; wet.l[i] += v * L * send; wet.r[i] += v * Q * send; } };
  const motif = Array.from({ length: 4 + Math.floor(r() * 3) }, () => ({ d: Math.floor(r() * R.scale.length), at: Math.floor(r() * 8) / 2 })).sort((a, b) => a.at - b.at);
  for (let b = 0, t = 0; t < seconds; b++, t += bar) {
    const c = R.chords[b % 4], I = Math.max(0, Math.min(1, intensity(t + bar / 2))), end = t + bar >= seconds - .1;
    if (R.pad) for (const [k, x] of c.entries()) for (const det of [-.06, .07]) { const f = hz(R.root + x + det), a = R.pad * .045 * (.5 + I), cut = 2 + Math.floor((1 + I * 5) * (1 + R.bright * 3)); const ph = r() * TAU; add(t - .3, bar + .9, det * 7 + (k - 1) * .2, .7, s => { const e = Math.min(1, Math.max(0, s) / .9) * Math.min(1, Math.max(0, bar + .9 - s) / .9); let v = 0; for (let h = 1; h <= cut; h++) v += Math.sin(TAU * f * h * s + ph * h) / (h * h ** .5); return v * a * e * (1 + .15 * Math.sin(TAU * .23 * s + k)); }); }
    if (R.bass && I > .2) { const f = hz(R.root + c[0] - 24); for (const at of (R.drum > .4 ? [0, 1.5, 2] : [0])) add(t + at * beat, beat * (R.drum > .4 ? 1.2 : 4), 0, .1, s => Math.tanh(Math.sin(TAU * f * s) * 1.6 + .3 * Math.sin(TAU * f * 2 * s)) * R.bass * .16 * (.4 + I * .6) * Math.min(1, s / .01) * Math.exp(-s * (R.drum > .4 ? 2.2 : .5))); }
    if (R.pluck) for (const [k, q] of motif.entries()) { if (r() > .45 + I * .5) continue; const deg = (q.d + (b % 4 === 3 ? 1 : 0)) % R.scale.length, f = hz(R.root + 12 + R.scale[deg] + (r() < .15 ? 12 : 0)), a = R.pluck * .13 * (.5 + r() * .5); add(t + q.at * beat + r() * .012, 2.6, (r() - .5) * .8, .55, s => (Math.sin(TAU * f * s + 1.6 * Math.exp(-s * 7) * Math.sin(TAU * f * 2 * s) * (.4 + R.bright)) * Math.exp(-s * 2.6) + .22 * Math.sin(TAU * f * 3 * s) * Math.exp(-s * 8)) * a * Math.min(1, s / .004)); if (end && k) break; }
    if (R.pulse && I > .35) for (let k = 0; k < 8; k++) { const f = hz(R.root + c[k % c.length] - 12); add(t + k * beat / 2, beat / 2, k % 2 ? .35 : -.35, .25, s => { let v = 0; for (let h = 1; h < 7; h++) v += Math.sin(TAU * f * h * s) / h; return v * R.pulse * .05 * (I - .2) * Math.exp(-s * 9) * Math.min(1, s / .005); }); }
    if (R.drum && I > .4) for (let k = 0; k < 8; k++) { const at = t + k * beat / 2; if (k % 4 === 0 || (k === 5 && r() < .4)) add(at, .35, 0, .08, s => Math.sin(TAU * (46 * s + 7 * (1 - Math.exp(-s * 26)))) * Math.exp(-s * 9) * R.drum * .4 * I); if (k % 4 === 2) add(at, .2, .05, .3, s => ((r() * 2 - 1) * .5 + Math.sin(TAU * 190 * s) * .4) * Math.exp(-s * 20) * R.drum * .16 * I); add(at, .05, .3, .1, s => (r() * 2 - 1) * Math.exp(-s * 90) * R.drum * .045 * I); }
  }
  reverb(wet, o, mood === 'playful' || mood === 'cool' ? .22 : .5);
  const fi = SR * .6, fo = SR * 2.2; let pk = 0; for (let i = 0; i < n; i++) { const g = Math.min(1, i / fi) * Math.min(1, (n - i) / fo); o.l[i] *= g; o.r[i] *= g; pk = Math.max(pk, Math.abs(o.l[i]), Math.abs(o.r[i])); }
  if (pk > 0) for (let i = 0; i < n; i++) { o.l[i] *= .8 / pk; o.r[i] *= .8 / pk; } return o;
}
function reverb(inp: Stereo, out: Stereo, mix: number) {
  for (const [s, d, k] of [[inp.l, out.l, 0], [inp.r, out.r, 23]] as const) {
    const acc = new Float32Array(s.length);
    for (const D of [1557, 1617, 1491, 1422, 1277, 1356]) { const L = Math.round(D * 1.5) + k, b = new Float32Array(L); let p = 0, lp = 0; for (let i = 0; i < s.length; i++) { const y = b[p]; lp = y * .72 + lp * .28; b[p] = s[i] + lp * .84; p = (p + 1) % L; acc[i] += y / 6; } }
    for (const D of [225, 556, 441]) { const L = D + k, b = new Float32Array(L); let p = 0; for (let i = 0; i < acc.length; i++) { const y = b[p], x = acc[i]; b[p] = x + y * .5; acc[i] = y - x * .5; p = (p + 1) % L; } }
    for (let i = 0; i < d.length; i++) d[i] += acc[i] * mix;
  }
}
/** One-pole filters are enough to shape noise into weather. */
const noise = (r: () => number) => { let lp = 0, hp = 0; return (low: number, high: number) => { const w = r() * 2 - 1; lp += (w - lp) * Math.min(1, TAU * high / SR); hp += (lp - hp) * Math.min(1, TAU * low / SR); return lp - hp; }; };
type Fx = (s: number, r: () => number) => (t: number) => number;
const env = (t: number, a: number, d: number) => t < 0 ? 0 : Math.min(1, t / a) * Math.exp(-Math.max(0, t - a) / d);
const hits = (times: number[], f: (t: number, k: number) => number) => (t: number) => { let v = 0; for (let k = 0; k < times.length; k++) { const x = t - times[k]; if (x >= 0 && x < 2.5) v += f(x, k); } return v; };
export const AMBIENCE: Record<string, Fx> = {
  wind: (_, r) => { const n = noise(r), p = r() * 9; return t => n(80, 420 + 300 * Math.sin(t * .4 + p) + 150 * Math.sin(t * 1.1)) * (1.1 + .7 * Math.sin(t * .53 + p)); },
  rain: (_, r) => { const a = noise(r), b = noise(r); let d = 0; return () => { if (r() < .0009) d = .6; d *= .985; return a(900, 7000) * .5 + b(200, 1200) * .3 + d * (r() - .5); }; },
  sea: (_, r) => { const a = noise(r), b = noise(r); return t => { const w = Math.max(0, Math.sin(t * .72)) ** 2; return a(60, 500) * (.6 + w) + b(1200, 6000) * w * .35; }; },
  city: (_, r) => { const a = noise(r), p = r() * 5; return t => a(40, 260) * 1.3 + Math.sin(TAU * 58 * t) * .012 * (1 + Math.sin(t * .3 + p)) + a(400, 900) * .12 * Math.max(0, Math.sin(t * .5 + p)); },
  room: (_, r) => { const a = noise(r); return t => a(50, 300) * .35 + Math.sin(TAU * 60 * t) * .008 + Math.sin(TAU * 120 * t) * .004; },
  forest: (_, r) => { const a = noise(r); let at = .6, f = 3200, len = .1; return t => { if (t > at + len) { at = t + .3 + r() * 2.2; f = 2600 + r() * 2400; len = .06 + r() * .12; } const x = t - at; return a(150, 900) * .35 + (x > 0 ? Math.sin(TAU * (f + 900 * Math.sin(x * 60)) * x) * Math.sin(Math.PI * x / len) * .05 : 0); }; },
  night: (_, r) => { const a = noise(r); return t => a(80, 400) * .25 + Math.sin(TAU * 4300 * t) * .018 * Math.max(0, Math.sin(TAU * 13 * t)) * (Math.sin(TAU * .6 * t) > 0 ? 1 : 0); },
  fire: (_, r) => { const a = noise(r); let c = 0; return () => { if (r() < .0006) c = .5 + r() * .5; c *= .97; return a(60, 500) * .7 + c * (r() - .5); }; },
  crowd: (_, r) => { const v = Array.from({ length: 9 }, () => ({ n: noise(r), f: 250 + r() * 600, s: 2 + r() * 3, p: r() * 9 })); return t => v.reduce((q, x) => q + x.n(x.f * .7, x.f * 1.4) * Math.max(0, Math.sin(t * x.s + x.p)), 0) * .35; },
  engine: (_, r) => { const a = noise(r); return t => Math.tanh(Math.sin(TAU * 42 * t) + .5 * Math.sin(TAU * 84 * t + Math.sin(t * 9))) * .12 + a(60, 300) * .5; },
  space: (_, r) => { const a = noise(r); return t => a(30, 120) * 1.6 + Math.sin(TAU * 55 * t) * .05 * (1 + Math.sin(t * .4)); },
};
export const EFFECTS: Record<string, { len: number; fx: Fx }> = {
  door: { len: 1.2, fx: (_, r) => { const n = noise(r); return t => (t < .6 ? Math.sin(TAU * (300 + 90 * Math.sin(t * 31)) * t) * .05 * (t / .6) : 0) + env(t - .62, .002, .06) * (n(40, 700) * 3 + Math.sin(TAU * 82 * t) * .7); } },
  knock: { len: 1, fx: (_, r) => { const n = noise(r); return hits([0, .24, .5], x => env(x, .001, .035) * (Math.sin(TAU * 165 * x) + n(200, 1500))); } },
  footsteps: { len: 2.4, fx: (_, r) => { const n = noise(r); return hits([0, .55, 1.12, 1.66], x => env(x, .003, .03) * n(90, 900) * 2 + env(x - .09, .003, .025) * n(400, 2500)); } },
  phone: { len: 2.2, fx: () => t => (t % 1.1 < .8 ? (Math.sin(TAU * 1180 * t) + Math.sin(TAU * 1460 * t)) * .22 * (Math.sin(TAU * 20 * t) > 0 ? 1 : .15) : 0) },
  glass: { len: 1.4, fx: (_, r) => { const p = Array.from({ length: 16 }, () => [r() * .35, 2200 + r() * 6500, .04 + r() * .16]); return t => p.reduce((q, [a, f, d]) => q + env(t - a, .001, d) * Math.sin(TAU * f * (t - a)) * .13, 0); } },
  thunder: { len: 4, fx: (_, r) => { const n = noise(r); return t => n(25, 60 + 500 * Math.exp(-t * 2)) * 4 * (env(t, .02, .5) + .7 * env(t - .5, .1, .9)); } },
  heartbeat: { len: 2.4, fx: () => hits([0, .26, 1.05, 1.31], (x, k) => env(x, .01, .07) * Math.sin(TAU * (52 - 8 * x) * x) * (k % 2 ? .6 : 1)) },
  whoosh: { len: .9, fx: (_, r) => { const n = noise(r); return t => { const w = Math.sin(Math.PI * Math.min(1, t / .9)) ** 2; return n(200 + 1500 * w, 500 + 5000 * w) * w * 1.3; }; } },
  impact: { len: 2, fx: (_, r) => { const n = noise(r); return t => Math.sin(TAU * (38 * t + 5 * (1 - Math.exp(-t * 18)))) * env(t, .002, .5) + n(40, 900) * env(t, .001, .09) * 1.6; } },
  click: { len: .15, fx: (_, r) => t => env(t, .0005, .004) * (r() - .5) * 1.4 + env(t - .06, .0005, .003) * (r() - .5) },
  bell: { len: 3, fx: () => t => [1, 2.76, 5.4, 8.93].reduce((q, h, i) => q + Math.sin(TAU * 520 * h * t) * Math.exp(-t * (1.1 + i * 1.6)) / (i + 1.5), 0) * .5 },
  paper: { len: .9, fx: (_, r) => { const n = noise(r); let g = 0; return () => { if (r() < .003) g = r(); g *= .996; return n(1800, 8000) * g * 1.4; }; } },
  splash: { len: 1.3, fx: (_, r) => { const n = noise(r); return t => n(300, 1500 + 4000 * Math.exp(-t * 4)) * env(t, .01, .3) * 1.8; } },
  beep: { len: .5, fx: () => t => (t % .25 < .12 ? Math.sin(TAU * 990 * t) * .3 : 0) },
  creak: { len: 1.4, fx: (_, r) => { const w = r() * 4; return t => { const f = 210 + 80 * Math.sin(t * 3 + w); return Math.tanh(Math.sin(TAU * f * t) * 4) * .12 * (Math.sin(TAU * 26 * t + 4 * Math.sin(t * 2)) > .2 ? 1 : 0) * Math.sin(Math.PI * Math.min(1, t / 1.4)); }; } },
  riser: { len: 2.5, fx: (_, r) => { const n = noise(r); return t => { const x = t / 2.5; return (n(200 + 2500 * x, 600 + 6000 * x) * .8 + Math.sin(TAU * (90 * t + 60 * t * t)) * .12) * x * x; }; } },
};
export function sfx(name: string, seconds?: number, seed = 3): Stereo {
  const e = Object.hasOwn(EFFECTS, name) ? EFFECTS[name] : null, a = Object.hasOwn(AMBIENCE, name) ? AMBIENCE[name] : null; if (!e && !a) throw new Error('Unknown sound: ' + name);
  const len = e ? e.len : seconds ?? 6, o = buf(len), r = rng(seed), f = (e ? e.fx : a!)(len, r), g = (a ? a : e!.fx)(len, rng(seed + 77)); let pk = 1e-6;
  for (let i = 0; i < o.l.length; i++) { const t = i / SR, k = a ? Math.min(1, t / .5) * Math.min(1, (len - t) / .5) : Math.min(1, (len - t) / .03), x = f(t) * k; o.l[i] = x; o.r[i] = a ? g(t) * k : x * .94; pk = Math.max(pk, Math.abs(o.l[i]), Math.abs(o.r[i])); }
  for (let i = 0; i < o.l.length; i++) { o.l[i] *= .7 / pk; o.r[i] *= .7 / pk; } return o;
}
export const interleave = (s: Stereo) => { const x = new Float32Array(s.l.length * 2); for (let i = 0; i < s.l.length; i++) { x[2 * i] = s.l[i]; x[2 * i + 1] = s.r[i]; } return x; };
