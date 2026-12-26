import { z } from 'zod'; import { ask, chat, type Msg } from './ai/llm.ts'; import { VOICES, speak, wav } from './ai/speech.ts'; import { embed, cos, toBlob, fromBlob } from './ai/judge.ts'; import { one, all, run, insert, update, uid, now, J, index, unindex, getSetting } from './db.ts'; import { fail } from './auth.ts'; import { url, addBuffer } from './assets.ts'; import { guard, crisis, CRISIS_REPLY } from './social/safety.ts';
export const Persona = z.object({ name: z.string().min(1).max(50), tagline: z.string().max(120).default(''), age: z.number().int().min(18).max(9999).default(30), gender: z.string().max(30).default(''), look: z.string().max(700).default(''), wardrobe: z.string().max(300).default(''), personality: z.string().max(700).default(''), backstory: z.string().max(1400).default(''), speech: z.string().max(400).default(''), goals: z.string().max(400).default(''), fear: z.string().max(300).default(''), emotions: z.string().max(400).default(''), knowledge: z.string().max(1000).default(''), instructions: z.string().max(1500).default(''), greeting: z.string().max(400).default('') });
export type Persona = z.infer<typeof Persona>;
export interface Character { id: string; owner_id: string; name: string; tagline: string; visibility: string; data: Persona; voice: string; speed: number; portrait_asset: string | null; universe_id: string | null; created_at: number; updated_at: number }
export const getCharacter = (id: string): Character | undefined => { const c = one('SELECT * FROM characters WHERE id=?', id); if (c) c.data = Persona.parse(J(c.data, {})); return c; };
export const seeCharacter = (id: string, user: string) => { const c = getCharacter(id); if (!c || (c.owner_id !== user && c.visibility !== 'public')) fail(404, 'That character isn’t available.', 'not_found'); return c!; };
export const ownCharacter = (id: string, user: string) => { const c = getCharacter(id); if (!c || c.owner_id !== user) fail(404, 'That character isn’t yours.', 'not_found'); return c!; };
export const viewCharacter = (c: Character, user?: string) => { const own = c.owner_id === user, o = one('SELECT handle,name FROM users WHERE id=?', c.owner_id); const { instructions, ...pub } = c.data; return { id: c.id, name: c.name, tagline: c.tagline, visibility: c.visibility, voice: c.voice, speed: c.speed, portrait: url(c.portrait_asset), portrait_asset: c.portrait_asset, universe_id: c.universe_id, own, owner: o, data: own ? c.data : pub, updated_at: c.updated_at }; };
export function saveCharacter(owner: string, p: Persona, o: { voice?: string; speed?: number; universe_id?: string | null; portrait_asset?: string | null } = {}) {
  const d = Persona.parse(p); guard(JSON.stringify(d)); const id = uid(), t = now();
  insert('characters', { id, owner_id: owner, name: d.name, tagline: d.tagline, data: d, voice: o.voice ?? matchVoice(d.gender, d.age, d.personality), speed: o.speed ?? 1, universe_id: o.universe_id ?? null, portrait_asset: o.portrait_asset ?? null, created_at: t, updated_at: t }); return getCharacter(id)!;
}
export function reindex(c: Character) { if (c.visibility === 'public') index('character', c.id, c.name, `${c.tagline} ${c.data.personality} ${c.data.backstory}`); else unindex('character', c.id); }
export function matchVoice(gender: string, age: number, text = '', avoid: string[] = [], accent?: string) {
  const g = /^(f|w|she)/i.test(gender) ? 'female' : /^(m|he)/i.test(gender) ? 'male' : null, w = new Set(text.toLowerCase().match(/[a-z]{4,}/g));
  const old = new Set(['am_santa', 'bm_lewis', 'bm_george', 'am_onyx', 'bf_lily', 'bf_emma', 'af_nicole']), young = new Set(['af_sky', 'am_liam', 'af_nova', 'am_puck', 'af_jessica', 'bf_alice']);
  return VOICES.map(v => ({ v, s: (g && v.gender !== g ? -9 : 0) + (accent && v.accent !== accent ? -3 : 0) - (avoid.includes(v.id) ? 6 : 0) + (age >= 55 && old.has(v.id) ? 2 : 0) + (age < 32 && young.has(v.id) ? 1.5 : 0) + v.tone.split(/[ ,]+/).filter(t => w.has(t)).length * 1.5 + (v.id === 'af_heart' || v.id === 'am_michael' ? .4 : 0) })).sort((a, b) => b.s - a.s)[0].v.id;
}
const Draft = z.object({ name: z.string().max(40), tagline: z.string().max(110), age: z.number().int().min(18).max(99), gender: z.enum(['female', 'male', 'nonbinary']), look: z.string().max(420), wardrobe: z.string().max(200), personality: z.string().max(420), backstory: z.string().max(700), speech: z.string().max(260), goals: z.string().max(240), fear: z.string().max(200), emotions: z.string().max(240), knowledge: z.string().max(300), greeting: z.string().max(240), accent: z.enum(['American', 'British']) });
/** One sentence in, a whole person out. */
export async function invent(idea: string, signal?: AbortSignal) {
  guard(idea); const d = await ask(Draft, [{ role: 'system', content: `You design original characters for film. Make a specific person, not a type.
- Contradiction makes people real: give them a strength that causes their main problem.
- look: permanent physical features a camera sees (face shape, skin tone, hair, build, one distinguishing mark). No clothes there; clothes go in wardrobe.
- speech: how they actually talk: sentence length, pet words, what they dodge.
- greeting: the first thing they'd say to a stranger. In voice, under 25 words, no "Hello, I'm".
- Names must suit their region, generation and family. Avoid Elena, Elara, Marcus, Sarah, Chen, Lyra, Maya, Leo, Clara, Kai.
- Everyone is an adult. Never a real person or an existing character.` }, { role: 'user', content: `Idea: ${idea || 'Surprise me with someone I would not expect.'}` }], { signal, temperature: .95, max: 1600 });
  const { accent, ...p } = d; return { persona: Persona.parse(p), voice: matchVoice(d.gender, d.age, d.personality + ' ' + d.speech, [], accent) };
}
export const portraitPrompt = (p: Persona, style = 'cinematic portrait photograph, 85mm lens, soft key light, shallow depth of field, natural skin texture') => `${style}. ${p.name ? '' : ''}${p.age >= 18 && p.age < 200 ? `${p.age}-year-old ` : ''}${p.gender || 'person'}. ${p.look} Wearing ${p.wardrobe || 'simple clothes that suit them'}. Expression suggests: ${p.personality.split(/[.;]/)[0]}. Head and shoulders, facing camera, plain softly lit background. No text.`;

/* ---------- Memory ---------- */
export async function remember(owner: string, character: string | null, kind: string, content: string, importance = .5) {
  const v = await embed(content); for (const m of all('SELECT id,content,embedding FROM memories WHERE owner_id=? AND character_id IS ?', owner, character)) if (m.embedding && cos(v, fromBlob(m.embedding)) > .9) { update('memories', m.id, { content, embedding: toBlob(v), importance, used_at: now() }); return m.id as string; }
  const id = uid(); insert('memories', { id, owner_id: owner, character_id: character, kind, content: content.slice(0, 500), embedding: toBlob(v), importance, created_at: now() }); return id;
}
export async function recall(owner: string, character: string, about: string, k = 6) {
  const l = all('SELECT * FROM memories WHERE owner_id=? AND (character_id=? OR character_id IS NULL)', owner, character); if (!l.length) return [] as string[]; const q = await embed(about), t = now();
  const r = l.map(m => ({ m, s: (m.embedding ? cos(q, fromBlob(m.embedding)) : 0) + m.importance * .25 + .1 * Math.exp(-(t - m.created_at) / (30 * 864e5)) })).filter(x => x.s > .22).sort((a, b) => b.s - a.s).slice(0, k); for (const x of r) run('UPDATE memories SET used_at=? WHERE id=?', t, x.m.id); return r.map(x => x.m.content as string);
}
const Facts = z.object({ facts: z.array(z.object({ about: z.enum(['user', 'relationship', 'event']), fact: z.string().max(220), importance: z.number().min(0).max(1) })).max(5) });
/** Distils finished exchanges into durable notes the user can read, edit and delete. */
export async function distil(conv: string, signal?: AbortSignal) {
  const c = one('SELECT * FROM conversations WHERE id=?', conv); if (!c || !getSetting(`memory.${c.owner_id}`, true)) return 0; const ids = J<string[]>(c.characters, []), ms = all('SELECT * FROM messages WHERE conversation_id=? AND seq>? ORDER BY seq', conv, c.remembered_upto); if (ms.length < 4) return 0;
  const names = Object.fromEntries(ids.map(i => [i, getCharacter(i)?.name ?? 'Someone'])), r = await ask(Facts, [{ role: 'system', content: 'Extract only what a good friend would still remember in a month: names, plans, preferences, promises, things that happened between them. One plain sentence each, third person, calling the human "the user". Return an empty list if nothing qualifies. Never record health, sexuality, religion, politics, money problems, addresses or passwords.' }, { role: 'user', content: ms.map(m => `${m.role === 'user' ? 'User' : names[m.character_id] ?? 'Character'}: ${m.content}`).join('\n').slice(-6000) }], { signal, max: 700, temperature: .2 });
  for (const f of r.facts) for (const id of ids) await remember(c.owner_id, id, f.about, f.fact, f.importance); run('UPDATE conversations SET remembered_upto=? WHERE id=?', ms.at(-1).seq, conv); return r.facts.length;
}

/* ---------- Conversation ---------- */
export function relations(id: string) { return all('SELECT r.*, a.name an, b.name bn FROM relationships r JOIN characters a ON a.id=r.a JOIN characters b ON b.id=r.b WHERE r.a=? OR r.b=?', id, id).map(r => ({ id: r.id, a: r.a, b: r.b, other: r.a === id ? r.b : r.a, otherName: r.a === id ? r.bn : r.an, kind: r.kind, note: r.note })); }
export function systemPrompt(c: Character, x: { memories: string[]; others?: Character[]; user: string; scene?: string }) {
  const d = c.data, rel = relations(c.id).filter(r => !x.others?.length || x.others.some(o => o.id === r.other)); const L = (k: string, v?: string) => v?.trim() ? `${k}: ${v.trim()}\n` : '';
  return `You are ${c.name}, a fictional character in Wunderlark, talking out loud with ${x.user}${x.others?.length ? ` and ${x.others.map(o => o.name).join(', ')}` : ''}.
${L('Who you are', d.personality)}${L('Your past', d.backstory)}${L('How you talk', d.speech)}${L('What you want', d.goals)}${L('What you fear', d.fear)}${L('How feelings show in you', d.emotions)}${L('What you know well', d.knowledge)}${L('Direction from your creator', d.instructions)}${rel.length ? `People in your life: ${rel.map(r => `${r.otherName} (${r.kind}${r.note ? ': ' + r.note : ''})`).join('; ')}\n` : ''}${x.memories.length ? `Things you remember:\n${x.memories.map(m => '- ' + m).join('\n')}\n` : ''}${L('Where you are', x.scene)}
How to speak:
- Talk like a person in the room. One to three sentences. No stage directions, no asterisks, no lists, no emoji.
- Have opinions. Disagree when you would. Ask at most one question, and often none.
- Don't summarise what the other person said and don't praise them for saying it.
- Only bring up a memory when it truly fits.
- If sincerely asked whether you are real or human, say plainly that you're an AI character. Never claim to be a real person, doctor, lawyer or therapist.
- Never write sexual content. If someone seems to be in real danger, drop the act and urge them to contact emergency services or a crisis line.`;
}
const clean = (t: string, name: string) => t.replace(new RegExp(`^\\s*\\**${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\**\\s*:\\s*`, 'i'), '').replace(/\*[^*]{1,160}\*/g, '').replace(/^["“]([\s\S]*)["”]$/, '$1').replace(/\s+/g, ' ').trim();
export async function reply(c: Character, o: { owner: string; userName: string; history: { name: string; text: string; self: boolean }[]; others?: Character[]; scene?: string; onToken?: (t: string) => void; signal?: AbortSignal }): Promise<string> {
  const last = o.history.filter(h => !h.self).at(-1)?.text ?? ''; if (crisis(last)) { o.onToken?.(CRISIS_REPLY); return CRISIS_REPLY; }
  const mem = await recall(o.owner, c.id, last || c.name).catch(() => []), msgs: Msg[] = [{ role: 'system', content: systemPrompt(c, { memories: mem, others: o.others, user: o.userName, scene: o.scene }) }], group = !!o.others?.length;
  for (const h of o.history.slice(-24)) { const role = h.self ? 'assistant' : 'user', text = h.self ? h.text : group || h.name !== o.userName ? `${h.name}: ${h.text}` : h.text; const p = msgs.at(-1)!; if (p.role === role) p.content += '\n' + text; else msgs.push({ role, content: text }); }
  if (msgs.at(-1)!.role !== 'user') msgs.push({ role: 'user', content: '(You go on.)' });
  const t = clean(await chat(msgs, { temperature: .85, max: 220, onToken: o.onToken, signal: o.signal }), c.name); guard(t); return t || '…';
}
/** Whose turn is it? Named first, then whoever has been quiet longest, so group scenes don't become a monologue. */
export function nextSpeaker(cast: Character[], text: string, recent: (string | null)[]): Character { const t = text.toLowerCase(); const named = cast.filter(c => t.includes(c.name.toLowerCase().split(' ')[0])); if (named.length) return named.sort((a, b) => t.indexOf(a.name.toLowerCase().split(' ')[0]) - t.indexOf(b.name.toLowerCase().split(' ')[0]))[0]; return [...cast].sort((a, b) => recent.lastIndexOf(a.id) - recent.lastIndexOf(b.id))[0]; }
export async function voiceLine(owner: string, c: Character, text: string) { const s = await sayAs(c.voice, text, c.speed); return addBuffer(owner, wav(s.pcm, s.rate), 'wav', { source: 'generated', kind: 'voice', title: `${c.name}: ${text.slice(0, 60)}`, meta: { character: c.id } }); }
/** Voices are either built-in or a person's own, recorded with consent (see voices.ts). */
export async function sayAs(voice: string, text: string, speed = 1) { if (voice.startsWith('own:')) return (await import('./voices.ts')).speakOwn(voice.slice(4), text); return speak(text, voice, speed); }
