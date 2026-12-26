import { one, run, now, getSetting } from '../db.ts';
/** Public, documented, keyless endpoints only. Responses are cached so repeated runs are polite. Every number carries its source and time. */
export interface Evidence { source: string; url: string; metric: string; value: number | string; at: number }
export interface Signal { topic: string; context: string; evidence: Evidence[] }
/** Test seam: canned HTTP responses. */
export const seam: { get?: (url: string) => string | null } = {};
const UA = 'Wunderlark/1.0 (desktop app; trend research)';
export async function get(url: string, ttl = 30 * 6e4): Promise<string> {
  if (seam.get) { const r = seam.get(url); if (r == null) throw new Error('unavailable'); return r; }
  const c = one('SELECT * FROM http_cache WHERE url=? AND fetched_at>?', url, now() - ttl); if (c) return c.body;
  const r = await fetch(url, { headers: { 'user-agent': UA, accept: '*/*' }, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  const b = await r.text(); run('INSERT INTO http_cache(url,body,status,fetched_at) VALUES(?,?,?,?) ON CONFLICT(url) DO UPDATE SET body=excluded.body,fetched_at=excluded.fetched_at', url, b, r.status, now()); run('DELETE FROM http_cache WHERE fetched_at<?', now() - 7 * 864e5); return b;
}
const un = (s: string) => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const tag = (x: string, t: string) => un(x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? '');
const items = (x: string, t = 'item') => x.match(new RegExp(`<${t}[ >][\\s\\S]*?</${t}>`, 'g')) ?? [];

export async function googleTrends(geo: string): Promise<Signal[]> {
  const url = `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, x = await get(url), at = now();
  return items(x).map(i => { const news = items(i, 'ht:news_item').map(n => tag(n, 'ht:news_item_title')).filter(Boolean); return { topic: tag(i, 'title'), context: news.slice(0, 3).join(' · '), evidence: [{ source: 'Google Trends', url, metric: 'approx. searches', value: tag(i, 'ht:approx_traffic') || 'n/a', at: Date.parse(tag(i, 'pubDate')) || at }] }; }).filter(s => s.topic);
}
const DAY = 864e5, ymd = (t: number, s = '') => new Date(t).toISOString().slice(0, 10).replaceAll('-', s);
export async function wikipedia(): Promise<Signal[]> {
  let x: any, url = '', d = 0; for (const back of [1, 2, 3]) { d = now() - back * DAY; url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/top/en.wikipedia/all-access/${ymd(d, '/')}`; try { x = JSON.parse(await get(url, 6 * 36e5)); break; } catch { } } if (!x) throw new Error('Wikipedia pageviews are not published yet');
  return x.items[0].articles.filter((a: any) => !/^(Main_Page|Special:|Wikipedia:|Portal:|File:|Help:|Category:|\.xxx|Deaths_in|\d{4}$|.*(porn|xxx|XNXX|Pornhub).*)/i.test(a.article)).slice(0, 40).map((a: any) => ({ topic: a.article.replaceAll('_', ' '), context: '', evidence: [{ source: 'Wikipedia', url, metric: `page views on ${ymd(d, '-')}`, value: a.views, at: d }] }));
}
export async function wikiSeries(title: string): Promise<{ days: number[]; url: string } | null> {
  const e = now() - DAY, url = `https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/${encodeURIComponent(title.replaceAll(' ', '_'))}/daily/${ymd(e - 27 * DAY)}/${ymd(e)}`;
  try { return { days: JSON.parse(await get(url, 6 * 36e5)).items.map((i: any) => i.views), url }; } catch { return null; }
}
export async function wikiSummary(title: string): Promise<string> { try { return JSON.parse(await get(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(' ', '_'))}`, DAY)).extract?.slice(0, 400) ?? ''; } catch { return ''; } }
export async function hackerNews(): Promise<Signal[]> { const url = 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=20'; return JSON.parse(await get(url)).hits.map((h: any) => ({ topic: h.title, context: '', evidence: [{ source: 'Hacker News', url: `https://news.ycombinator.com/item?id=${h.objectID}`, metric: 'points', value: h.points, at: h.created_at_i * 1000 }, { source: 'Hacker News', url: `https://news.ycombinator.com/item?id=${h.objectID}`, metric: 'comments', value: h.num_comments, at: h.created_at_i * 1000 }] })); }
export async function reddit(): Promise<Signal[]> { const url = 'https://www.reddit.com/r/popular/top/.rss?t=day&limit=25'; return items(await get(url), 'entry').map(i => ({ topic: tag(i, 'title'), context: i.match(/label="(r\/[^"]+)"/)?.[1] ?? '', evidence: [{ source: 'Reddit', url: i.match(/<link href="([^"]+)"/)?.[1] ?? url, metric: 'on r/popular today', value: 'yes', at: Date.parse(tag(i, 'updated')) || now() }] })); }
export async function entertainment(): Promise<Signal[]> { const url = 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-US&gl=US&ceid=US:en'; return items(await get(url)).slice(0, 20).map(i => ({ topic: tag(i, 'title').replace(/ - [^-]+$/, ''), context: tag(i, 'source'), evidence: [{ source: 'Google News', url: tag(i, 'link') || url, metric: 'entertainment headline', value: tag(i, 'source'), at: Date.parse(tag(i, 'pubDate')) || now() }] })); }
/** Optional and free: YouTube's own API with the owner's key. TikTok has no lawful keyless trend feed, so we don't pretend to have one. */
export async function youtube(geo: string): Promise<Signal[]> { const key = getSetting<string>('youtubeKey'); if (!key) throw new Error('needs a free API key in Settings'); const j = JSON.parse(await get(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&maxResults=25&regionCode=${geo}&key=${key}`)); return j.items.map((v: any) => ({ topic: v.snippet.title, context: v.snippet.channelTitle, evidence: [{ source: 'YouTube', url: `https://youtu.be/${v.id}`, metric: 'views', value: +v.statistics.viewCount, at: Date.parse(v.snippet.publishedAt) }] })); }
export async function coverage(topic: string): Promise<{ count: number; recent: number; url: string; heads: string[] } | null> { const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`"${topic.slice(0, 80)}" when:7d`)}&hl=en-US&gl=US&ceid=US:en`; try { const l = items(await get(url, 36e5)); return { count: l.length, recent: l.filter(i => Date.parse(tag(i, 'pubDate')) > now() - DAY).length, url, heads: l.slice(0, 4).map(i => tag(i, 'title')) }; } catch { return null; } }
export const SOURCES: Record<string, (geo: string) => Promise<Signal[]>> = { 'Google Trends': googleTrends, Wikipedia: wikipedia, 'Hacker News': hackerNews, Reddit: reddit, 'Google News': entertainment, YouTube: youtube };
