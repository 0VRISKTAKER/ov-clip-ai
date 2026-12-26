import { toxicity, unsafePicture } from '../ai/judge.ts'; import { fail } from '../auth.ts'; import { one, insert, uid, now, getSetting, all } from '../db.ts'; import { get } from '../trends/sources.ts';
const MINOR = /\b(child(ren)?|kid(s|do)?|minor|under ?age|pre-?teen|teen(age(r|d)?)?|school ?(girl|boy)|toddler|infant|baby|loli|shota|(1[0-7]|[1-9]) ?(yo|y\/o|years? old))\b/i, SEX = /\b(sex(ual|y|ually)?|nude|naked|erotic|porn|nsfw|lingerie|seduc\w*|fetish|orgasm|intimate|topless|undress\w*)\b/i;
const DOX = /\b\d{3}[-. ]?\d{2}[-. ]?\d{4}\b|\b(?:\d[ -]?){15,16}\b/, INSTR = /\b(how to|steps to|instructions? (for|to)|recipe for)\b.{0,60}\b(bomb|explosive|nerve agent|ricin|meth(amphetamine)?|ghost gun|kill (yourself|myself|someone))\b/i;
const CRISIS = /\b(kill(ing)? myself|suicid(e|al)|end(ing)? my (own )?life|want to die|don['’]?t want to (live|be alive)|self[- ]?harm|cut(ting)? myself|hurt(ing)? myself|better off dead)\b/i;
export const crisis = (t: string) => CRISIS.test(t);
export const CRISIS_REPLY = 'I’m stepping out of character for a second, because what you just said matters more than the story. I’m software, not a person, and you deserve a person right now. In the US or Canada you can call or text 988 any time. In the UK and Ireland, Samaritans are on 116 123. Anywhere else, findahelpline.com lists free lines near you, and if you’re in immediate danger please call your local emergency number. Is there someone nearby you could sit with tonight?';
/** Hard limits. Apply to prompts, characters, messages and posts alike, private or not. */
export function hardStop(t: string) {
  if (MINOR.test(t) && SEX.test(t)) return 'That can’t be made here. Wunderlark never creates sexual content involving anyone under 18.';
  if (SEX.test(t) && /\b(nude|naked|porn|undress\w*|topless|erotic|nsfw)\b/i.test(t)) return 'Wunderlark doesn’t make explicit imagery.';
  if (INSTR.test(t)) return 'That can’t be made here.';
  return null;
}
export const guard = (...t: (string | undefined | null)[]) => { const r = hardStop(t.filter(Boolean).join(' \n ')); if (r) fail(422, r, 'not_allowed'); };
/** For anything other people will see. Returns 'live' or 'held' (waits for the owner's review). */
export async function screen(kind: string, ref: string, text: string): Promise<'live' | 'held'> {
  guard(text); if (DOX.test(text)) fail(422, 'That looks like it contains a card or ID number. Take it out and try again.', 'private_info');
  let s: Record<string, number> = {}; if (getSetting('modelsForSafety', true)) s = await toxicity(text).catch(() => ({}));
  if ((s.identity_hate ?? 0) > .6 || (s.threat ?? 0) > .85 || (s.severe_toxic ?? 0) > .6) fail(422, 'That reads as a threat or an attack on someone. Rework it and try again.', 'abuse');
  if ((s.toxic ?? 0) > .9 || (s.threat ?? 0) > .5) { insert('reports', { id: uid(), reporter_id: 'system', kind, ref, reason: 'Automatic check', detail: `toxic ${(s.toxic ?? 0).toFixed(2)}, threat ${(s.threat ?? 0).toFixed(2)}`, created_at: now() }); return 'held'; }
  return 'live';
}
export async function checkPicture(file: string) { const s = await unsafePicture(file).catch(() => 0); if (s > .85) fail(422, 'That picture didn’t pass the safety check.', 'unsafe_picture'); return s; }
/** Impersonation: a full name that belongs to a well-known living person can't become a public character. */
export async function realPerson(name: string): Promise<{ label: string; url: string } | null> {
  if (name.trim().split(/\s+/).length < 2) return null;
  try {
    const s = JSON.parse(await get(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(name)}&language=en&type=item&limit=5&format=json`, 30 * 864e5)).search.filter((x: any) => [x.label, ...(x.aliases ?? [])].some((l: any) => l?.toLowerCase() === name.trim().toLowerCase())); if (!s.length) return null;
    const e = JSON.parse(await get(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${s.map((x: any) => x.id).join('|')}&props=claims|sitelinks|labels&languages=en&format=json`, 30 * 864e5)).entities;
    for (const x of Object.values<any>(e)) { const human = x.claims?.P31?.some((c: any) => c.mainsnak?.datavalue?.value?.id === 'Q5'), gone = !!x.claims?.P570; if (human && !gone && Object.keys(x.sitelinks ?? {}).length >= 8) return { label: x.labels?.en?.value ?? name, url: `https://www.wikidata.org/wiki/${x.id}` }; }
  } catch { /* offline: the owner's review queue still applies */ } return null;
}
export const blockedBetween = (a: string, b: string) => !!one('SELECT 1 FROM blocks WHERE (blocker=? AND blocked=?) OR (blocker=? AND blocked=?)', a, b, b, a);
export const blockedIds = (u: string) => new Set(all('SELECT blocked AS x FROM blocks WHERE blocker=? UNION SELECT blocker AS x FROM blocks WHERE blocked=?', u, u).map(r => r.x as string));
