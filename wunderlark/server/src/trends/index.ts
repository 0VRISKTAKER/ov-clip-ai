import { z } from 'zod'; import { SOURCES, wikiSeries, coverage, wikiSummary, type Signal, type Evidence } from './sources.ts'; import { ask } from '../ai/llm.ts'; import { insert, now, uid, one, J } from '../db.ts';
export interface Trend { topic: string; context: string; stage: 'emerging' | 'rising' | 'peaking' | 'established' | 'fading' | 'unmeasured'; momentum: number | null; attention: number | null; saturation: number | null; score: number; evidence: Evidence[]; series?: number[]; insight?: { tension: string; feeling: string; audience: string; story: string; potential: number; sensitive: boolean } }
export interface TrendRun { id: string; geo: string; at: number; sources: { name: string; ok: boolean; count: number; error?: string }[]; trends: Trend[] }
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\b(the|a|an)\b/g, '').replace(/\s+/g, ' ').trim();
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const num = (v: any) => typeof v === 'number' ? v : +String(v).replace(/[^\d.]/g, '') * (/k/i.test(String(v)) ? 1e3 : /m/i.test(String(v)) ? 1e6 : 1) || 0;
/** Momentum is measured, never guessed: yesterday against this page's own 28-day median. */
export function classify(days: number[]): { stage: Trend['stage']; momentum: number } {
  const last = days.at(-1) ?? 0, base = Math.max(300, med(days.slice(0, -3))), prev = Math.max(1, days.at(-2) ?? 1), momentum = +(last / base).toFixed(2), recent = days.slice(-7), hot = recent.filter(d => d > base * 2.5).length;
  const stage = momentum < 1.4 ? (Math.max(...recent) > base * 3 ? 'fading' : 'established') : last < prev * .8 ? 'fading' : hot <= 2 && last > prev * 1.15 ? 'emerging' : last > prev * 1.08 ? 'rising' : 'peaking'; return { stage, momentum };
}
/** Tragedies and private individuals are not raw material. */
export const OFFLIMITS = /\b(dead|dies|died|death|obituary|killed|kill(s|ing)?|murder|shooting|shot|stabb|suicide|crash|earthquake|bomb|war|attack|hostage|missing (child|girl|boy|person)|cancer|rape|abuse|assault|massacre|famine|terror|funeral|arrest|lawsuit|indict)/i;
export async function research(o: { geo?: string; analyse?: boolean; signal?: AbortSignal; limit?: number } = {}): Promise<TrendRun> {
  const geo = (o.geo ?? 'US').toUpperCase().slice(0, 2), res = await Promise.all(Object.entries(SOURCES).map(async ([name, f]) => { try { const s = await f(geo); return { name, ok: true, count: s.length, s }; } catch (e: any) { return { name, ok: false, count: 0, error: String(e.message).slice(0, 140), s: [] as Signal[] }; } }));
  const map = new Map<string, Signal>(); for (const r of res) for (const s of r.s) { const k = norm(s.topic); if (!k || k.length < 3) continue; const e = map.get(k) ?? [...map].find(([q]) => q.length > 7 && k.length > 7 && (q.includes(k) || k.includes(q)))?.[1]; if (e) { e.evidence.push(...s.evidence); e.context ||= s.context; } else map.set(k, { ...s, evidence: [...s.evidence] }); }
  const pre = [...map.values()].filter(s => !OFFLIMITS.test(s.topic + ' ' + s.context)).map(s => ({ s, w: new Set(s.evidence.map(e => e.source)).size * 3 + Math.log10(1 + Math.max(...s.evidence.map(e => num(e.value)))) })).sort((a, b) => b.w - a.w).slice(0, o.limit ?? 22);
  const trends: Trend[] = await Promise.all(pre.map(async ({ s }) => {
    const [series, cov] = await Promise.all([s.topic.split(' ').length <= 7 ? wikiSeries(s.topic) : null, coverage(s.topic)]), t: Trend = { topic: s.topic, context: s.context, stage: 'unmeasured', momentum: null, attention: null, saturation: null, score: 0, evidence: [...s.evidence] };
    if (series && series.days.length >= 14) { Object.assign(t, classify(series.days)); t.series = series.days; t.attention = series.days.at(-1)!; t.evidence.push({ source: 'Wikipedia', url: series.url, metric: 'growth vs 28-day median', value: `${t.momentum}×`, at: now() }); }
    if (cov) { t.saturation = Math.min(1, cov.count / 100); t.evidence.push({ source: 'Google News', url: cov.url, metric: 'articles in 7 days (feed caps at 100)', value: cov.count, at: now() }); t.context ||= cov.heads.slice(0, 2).join(' · '); }
    const searches = Math.max(0, ...s.evidence.filter(e => e.source === 'Google Trends').map(e => num(e.value)));
    const m = t.momentum ? Math.min(1, Math.log2(Math.max(1, t.momentum)) / 5) : searches ? .4 : .2, a = Math.min(1, Math.log10(1 + Math.max(t.attention ?? 0, searches)) / 6), early = { emerging: 1, rising: .85, unmeasured: .5, peaking: .45, established: .3, fading: .1 }[t.stage];
    t.score = +(100 * (.32 * m + .23 * a + .3 * early + .15 * (1 - (t.saturation ?? .5)))).toFixed(1); return t;
  }));
  trends.sort((a, b) => b.score - a.score); if (OFFLIMITS.source) for (let i = trends.length - 1; i >= 0; i--) if (OFFLIMITS.test(trends[i].context)) trends.splice(i, 1);
  if (o.analyse && trends.length) await analyse(trends.slice(0, 8), o.signal);
  if (o.analyse) trends.sort((a, b) => rank(b) - rank(a));
  const r: TrendRun = { id: uid(), geo, at: now(), sources: res.map(({ s, ...x }) => x), trends }; insert('trend_runs', { id: r.id, geo, result: r, created_at: r.at }); return r;
}
export const rank = (t: Trend) => t.score * .5 + (t.insight ? (t.insight.sensitive ? -50 : t.insight.potential * 6) : 0);
const Insights = z.object({ insights: z.array(z.object({ number: z.number().int().min(1).max(8), tension: z.string().max(180).describe('the human question under the topic'), feeling: z.string().max(60), audience: z.string().max(90), story: z.string().max(200).describe('an original situation this suggests, with invented people'), potential: z.number().int().min(1).max(10), sensitive: z.boolean().describe('true if it involves tragedy, crime, illness, politics or a private person') })).max(8) });
async function analyse(l: Trend[], signal?: AbortSignal) {
  await Promise.all(l.map(async t => { if (!t.context || t.context.length < 40) t.context = (t.context + ' ' + await wikiSummary(t.topic)).trim(); }));
  const r = await ask(Insights, [{ role: 'system', content: 'You are a research analyst for a film studio. You look underneath what people are clicking on for the human tension that will still matter next month. Never propose using the real people, shows, teams or events themselves: only the feeling underneath. Do not state any statistics.' }, { role: 'user', content: `Topics getting attention right now:\n${l.map((t, i) => `${i + 1}. ${t.topic}: ${t.context.slice(0, 260)}`).join('\n')}\n\nFor each, give the insight. Score story potential honestly: most topics are 3 to 5.` }], { signal, max: 2600, temperature: .7 });
  for (const x of r.insights) { const t = l[x.number - 1]; if (t) t.insight = { tension: x.tension, feeling: x.feeling, audience: x.audience, story: x.story, potential: x.potential, sensitive: x.sensitive }; }
}
export const latestTrends = (geo = 'US', maxAge = 6 * 36e5): TrendRun | undefined => J(one('SELECT result FROM trend_runs WHERE geo=? AND created_at>? ORDER BY created_at DESC LIMIT 1', geo, now() - maxAge)?.result);
