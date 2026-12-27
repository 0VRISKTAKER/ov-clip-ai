/** Long stories: one plan, one shoot, released as a single film or as eight parts. Short larks never come through here. */
import path from 'node:path'; import fs from 'node:fs'; import { z } from 'zod';
import { handle, type Ctx } from './engine.ts'; import { MOVIE, type Brief, type Shot } from './crew.ts'; import { ask } from '../ai/llm.ts'; import { Spine, spinePrompt, Knots, knotsPrompt, partFor, partPrompt, PARTS } from '../story/movie.ts';
import { sceneFor, scenePrompt, type Scene } from '../story/scene.ts'; import { seeds, shuffle } from '../story/deck.ts'; import { lintConcept, lintScript, lintScore, type Issue } from '../story/lints.ts'; import { GENRES, type Concept } from '../story/craft.ts';
import { guard } from '../social/safety.ts'; import { all, one, run, insert, update, uid, now, J, tx } from '../db.ts'; import { render, type Timeline } from '../render/timeline.ts'; import { addFile } from '../assets.ts';

const B = (c: Ctx) => c.prod.brief as Brief; const clip = (s: string, n: number) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
/** The plan: one story big enough for eight parts, checked once for holes before anything is written on top of it. */
handle('spine', async c => {
  const b = B(c), seed = b.idea ? { does: b.idea, until: c.state.insights?.[0]?.tension ?? '' } : seeds(1)[0], genre = b.genre ?? shuffle(['comedy drama', 'mystery', 'romance', 'family'])[0], turned = (c.state.rejections ?? []).slice(-3).join(' ');
  const o = { does: seed.does, until: seed.until, genre }; const m = spinePrompt(o); if (turned) m[1].content += `\n\nThe owner has already turned these down, so go somewhere else entirely: ${turned}`;
  c.progress(.1, 'Planning the whole story'); const s = await ask(Spine, m, { signal: c.signal, temperature: .85, max: 1500 }); guard(JSON.stringify(s));
  c.progress(.6, 'Looking for holes'); const k = await ask(Knots, knotsPrompt(s, o), { signal: c.signal, temperature: .4, max: 700 }); s.truth = k.truth; s.secret = k.secret; if (k.unexplained.length) c.log(`Mended the plan: ${k.unexplained[0]}`);
  const g = (GENRES as readonly string[]).includes(genre) ? genre : 'drama'; const concept = { title: s.title, genre: g, logline: s.logline, who: s.lead, want: s.want, why: s.truth, obstacle: s.other, hook: s.first_image, turn: s.secret, ending: s.last_image, premise: `${seed.does} ${seed.until}`.trim() } as unknown as Concept;
  c.patch(q => { q.movie = { spine: s, parts: [] }; q.concept = concept; q.concept_notes = lintConcept(concept).map(i => i.note); q.approved = false; }); update('productions', c.prod.id, { title: s.title }); c.log(`“${s.title}”: ${s.logline}`, 'note'); return { title: s.title };
});
/** Part by part, each one caused by the last. Finished parts survive a restart. */
handle('parts', async c => {
  const s = c.state.movie.spine; for (let i = c.state.movie.parts.length; i < PARTS.length; i++) { c.progress(i / PARTS.length, `Part ${i + 1} of ${PARTS.length}`); const before = c.state.movie.parts, p = await ask(partFor(s.places), partPrompt(s, i, before), { signal: c.signal, temperature: .8, max: 500 }); guard(JSON.stringify(p)); c.patch(q => { q.movie.parts[i] = p; }); }
  c.log(`Eight parts planned across ${new Set(c.state.movie.parts.map((p: any) => p.place)).size} places.`); return { parts: PARTS.length };
});
/** Scenes are written talk first, then staged. A scene the rules object to gets one more go, and the better one stays. */
handle('scenes', async c => {
  const { spine, parts } = c.state.movie, t = c.state.treatment, cast = t.cast.map((p: any) => p.name) as string[];
  for (let i = (c.state.movie.scenes ?? []).length; i < PARTS.length; i++) {
    c.progress(i / PARTS.length, `Scene ${i + 1} of ${PARTS.length}`); const before = (c.state.movie.scenes ?? []) as Scene[]; let best: { s: Scene; bad: Issue[] } | undefined;
    for (let k = 0; k < 2; k++) { const r = await ask(sceneFor(cast, MOVIE.moments), scenePrompt({ spine, parts, i, cast: t.cast, before, n: MOVIE.moments, fix: best?.bad.map(x => x.note) }), { signal: c.signal, temperature: .75, max: 1900 }); guard(JSON.stringify(r)); const s = tidy(r, cast), bad = lintScript(asScript(spine, [s], t.plant), cast).filter(x => x.severity > 1); if (!best || lintScore(bad) > lintScore(best.bad)) best = { s, bad }; if (!best.bad.some(x => x.severity === 3)) break; }
    c.patch(q => { q.movie.scenes = [...(q.movie.scenes ?? []), best!.s]; });
  }
  const s = asScript(spine, c.state.movie.scenes, t.plant), issues = lintScript(s, cast), lint = lintScore(issues); // No critic's mark here: the ones we tried couldn't tell a good story from a poor one. The owner reads it instead.
  c.patch(q => { q.script = s; q.review = { issues, reviews: [], lint, critics: null, total: lint }; q.drafts = [{ at: now(), draft: 1, script: s, review: q.review }]; }); c.log(`${s.moments.length} moments in eight scenes. The rules found ${issues.length} thing${issues.length === 1 ? '' : 's'} to look at.`); return { moments: s.moments.length };
});
export function tidy(s: Scene, cast: string[]): Scene { return { ...s, moments: s.moments.map(m => { const line = m.speaker ? m.line.trim().replace(/^["“]|["”]$/g, '') : '', speaker = line && cast.includes(m.speaker) ? m.speaker : '', who = [...new Set(m.who)]; return { ...m, line: speaker ? line : '', speaker, who: speaker && !who.includes(speaker) ? [speaker, ...who].slice(0, 3) : who }; }) }; }
export function asScript(sp: any, scenes: Scene[], plant: string) {
  const moments = scenes.flatMap((s, i) => s.moments.map(m => ({ ...m, part: i + 1 }))), key = plant.toLowerCase().split(/\s+/).at(-1)!, at = moments.map((m, i) => `${m.action} ${m.shows}`.toLowerCase().includes(key) ? i + 1 : 0).filter(Boolean), setup = Math.min(at[0] ?? 2, MOVIE.moments, moments.length), pay = at.findLast(n => n > setup) ?? Math.max(setup, moments.length - 1);
  return { title: sp.title, logline: clip(sp.logline, 300), hook: clip(sp.first_image, 200), moments, plant: { object: clip(plant, 60), setup, payoff: pay }, ending: clip(sp.last_image, 200), change: clip(sp.want, 200) };
}

/** Two people talking are filmed from the same two or three positions. A line said from a position we already have needs no new picture. */
export function setups(shots: Shot[]): Map<string, string> { const seen = new Map<string, string>(), out = new Map<string, string>(); for (const s of shots) { if (!s.part || !s.line || !s.who.length) continue; const k = [s.part, s.place, s.time, s.speaker, [...s.who].sort().join('+')].join('|').toLowerCase(), first = seen.get(k); if (first) out.set(s.id, first); else seen.set(k, s.id); } return out; }

/** Cuts one part out of the finished edit, whatever the owner has done to it since. */
export function slice(t: Timeline, from: number, to: number): Timeline {
  const cut = structuredClone(t); for (const k of cut.tracks) k.clips = k.clips.flatMap(q => { const a = Math.max(q.start, from), b = Math.min(q.start + q.dur, to); if (b - a < .05) return []; const n = { ...q, start: +(a - from).toFixed(3), dur: +(b - a).toFixed(3), in: +(q.in + (a - q.start) * q.speed).toFixed(3) }; if (a > q.start) n.fadeIn = 0; if (b < q.start + q.dur) n.fadeOut = k.role === 'music' ? .5 : 0; if (n.start === 0) delete (n as any).transition; return [n]; }); return cut;
}
export function bounds(t: Timeline, shots: Shot[]) { const v = t.tracks.find(k => k.role === 'picture') ?? t.tracks.find(k => k.kind === 'video')!, part = new Map(shots.map(s => [s.id, s.part])); const out: { part: number; from: number; to: number }[] = []; for (const q of [...v.clips].sort((a, b) => a.start - b.start)) { const p = part.get((q as any).shot) ?? out.at(-1)?.part ?? 1, l = out.at(-1); if (l && p <= l.part) l.to = Math.max(l.to, q.start + q.dur); else out.push({ part: p, from: q.start, to: q.start + q.dur }); } out.forEach((x, i) => { if (out[i + 1]) x.to = out[i + 1].from; }); const end = Math.max(...t.tracks.flatMap(k => k.clips.map(q => q.start + q.dur))); if (out.length) out.at(-1)!.to = end; return out; }

handle('episodes', async c => {
  const p = one('SELECT * FROM productions WHERE id=?', c.prod.id)!, s = c.state, t = J<Timeline>(one('SELECT timeline FROM projects WHERE id=?', p.project_id)!.timeline), cuts = bounds(t, s.shots), made: { n: number; asset: string }[] = [];
  for (const [i, x] of cuts.entries()) { const f = await render(slice(t, x.from, x.to), { preset: 'hd', signal: c.signal, on: (v, n) => c.progress((i + v) / cuts.length, `Part ${i + 1} of ${cuts.length}. ${n}`), title: `${s.script.title}, part ${i + 1}` }); const a = await addFile(p.owner_id, f, { source: 'generated', kind: 'video', title: `${s.script.title}, part ${i + 1}`, meta: { production: p.id, part: i + 1 } }); made.push({ n: i + 1, asset: a.id }); }
  let show = p.show_id as string | null; tx(() => {
    if (!show) { let un = p.universe_id; if (!un) { un = uid(); insert('universes', { id: un, owner_id: p.owner_id, name: clip(s.script.title, 80), logline: s.script.logline, created_at: now() }); } show = uid(); insert('shows', { id: show, owner_id: p.owner_id, title: clip(s.script.title, 80), kind: 'series', logline: s.script.logline, universe_id: un, cover_asset: p.poster_asset, created_at: now() }); update('productions', p.id, { show_id: show, universe_id: un }); }
    const old = all('SELECT id FROM episodes WHERE production_id=? ORDER BY season,number', p.id); let n = (one('SELECT max(number) m FROM episodes WHERE show_id=? AND season=1', show)?.m ?? 0) as number;
    made.forEach((m, i) => old[i] ? update('episodes', old[i].id, { video_asset: m.asset }) : insert('episodes', { id: uid(), show_id: show, number: ++n, title: `Part ${m.n}`, production_id: p.id, video_asset: m.asset, created_at: now() })); for (const e of old.slice(made.length)) run('DELETE FROM episodes WHERE id=?', e.id); });
  c.log(`Released in ${made.length} parts. Each one stops on its question.`, 'note'); return { show, parts: made.length };
});
