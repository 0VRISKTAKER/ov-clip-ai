/**
 * The deterministic half of the quality gate. A model grading its own work is lenient; these rules aren't.
 * Every rule names the exact place it fired so the rewrite can be specific.
 */
export interface Moment { place: string; time?: string; who: string[]; action: string; speaker?: string; line?: string; delivery?: string; shows?: string }
export interface Script { title: string; logline: string; hook: string; moments: Moment[]; plant?: { object: string; setup: number; payoff: number }; ending: string; change: string }
export interface Issue { rule: string; severity: 1 | 2 | 3; where: string; note: string }

export const STOCK_NAMES = ['elara', 'elena', 'lyra', 'kael', 'aria', 'marcus', 'sarah', 'chen', 'blackwood', 'thorne', 'voss', 'eleanor', 'seraphina', 'zara', 'orion', 'luna', 'nova', 'evelyn', 'whitmore', 'sterling', 'ravenwood', 'aurora', 'jaxon', 'ethan', 'maya', 'alex', 'jack', 'emma', 'lily', 'mira', 'finn', 'leo', 'vance', 'kai', 'silas', 'elias', 'clara', 'theo'];
const CLICHES: [RegExp, string][] = [[/little did (he|she|they|i) know/i, 'little did they know'], [/in a world (where|of)/i, 'in a world where'], [/testament to/i, 'a testament to'], [/shivers? down/i, 'shivers down the spine'], [/not so different,? (you and i|after all)/i, 'we’re not so different'], [/we need to talk/i, 'we need to talk'], [/what have you done/i, 'what have you done'], [/i('ve| have) been (waiting|expecting) (for )?you/i, 'I’ve been waiting for you'], [/you don['’]t understand/i, 'you don’t understand'], [/something('s| is) (wrong|not right|off)/i, 'something’s wrong'], [/this can['’]?t be (happening|real)/i, 'this can’t be happening'], [/it was (all )?(just )?a dream/i, 'it was a dream'], [/the truth is out there|nothing is (as|what) it seems/i, 'nothing is as it seems'], [/time is running out/i, 'time is running out'], [/there('s| is) no (going|turning) back/i, 'no turning back'], [/dance of|tapestry|symphony of|whispers of/i, 'ornamental filler'], [/(eyes|voice) (glistening|trembling|filled) with (tears|emotion|unshed)/i, 'eyes filled with emotion'], [/are you (okay|alright|ok)\?/i, 'are you okay?'], [/trust me/i, 'trust me'], [/who are you\?/i, 'who are you?'], [/for the first time in (years|a long time|forever)/i, 'for the first time in years'], [/(it['’]?s|that['’]?s) not (just )?(a|an|about) [^.]{2,30}[.,;—] ?(it['’]?s|that['’]?s)/i, 'it’s not X, it’s Y']];
const PREMISES: [RegExp, string][] = [[/simulat(ion|ed reality)/i, 'it was a simulation'], [/amnesia|wakes? up with no memory/i, 'amnesia'], [/chosen one|prophecy/i, 'the chosen one'], [/(was|been|is|already) dead (all along|the whole time)|she('s| is) a ghost/i, 'dead all along'], [/time loop|reliv(es|ing) the same day/i, 'time loop'], [/rogue ai|ai (becomes?|gains?) (sentien|conscious|self-aware)|sentient ai/i, 'the AI wakes up'], [/evil twin|doppelg/i, 'the double'], [/(save|end) (of )?the world/i, 'save the world'], [/mysterious (stranger|figure|package|letter|door|signal)/i, 'a mysterious something']];
const NOSE = /\b(i('m| am)|i feel|you('re| are)|we('re| are)) (so |very |really |just )?(sad|angry|scared|afraid|lonely|happy|worried|terrified|heartbroken|furious|nervous|jealous|ashamed)\b/i;
const EXPO = /\b(as you know|like i (said|told you) (before|yesterday)|remember when we|ever since (the|our|your|my) \w+ (died|left|happened|accident)|because (you|he|she|i) (always|never) (wanted|loved|believed))/i;
const TITLES = /^(the last|echoes?|whispers?|shadows?|beyond|the secret|silent|eternal|fragments?|threads?) (of|the|in)?\b/i;
const words = (s: string) => s.toLowerCase().match(/[a-z’']+/g) ?? [];
const STOP = new Set('the a an and or but to of in on at it is was i you he she we they that this for with as be are my your not do so if me him her his what have had just no up out all from there about get got can’t don’t it’s i’m'.split(' '));

export function lintConcept(c: { title: string; logline: string; hook?: string; turn?: string; ending?: string }): Issue[] {
  const t = [c.title, c.logline, c.hook, c.turn, c.ending].join(' '), o: Issue[] = [];
  for (const [r, n] of PREMISES) if (r.test(t)) o.push({ rule: 'recycled-premise', severity: 3, where: c.title, note: `Leans on “${n}”.` });
  for (const [r, n] of CLICHES) if (r.test(t)) o.push({ rule: 'cliche', severity: 2, where: c.title, note: `Uses “${n}”.` });
  if (TITLES.test(c.title)) o.push({ rule: 'stock-title', severity: 1, where: c.title, note: 'The title follows a stock pattern.' });
  if (/\b(discovers?|learns?|realizes?) (that )?(a|the|his|her|their) (dark |hidden |shocking )?(secret|truth)/i.test(t)) o.push({ rule: 'vague-secret', severity: 2, where: c.title, note: 'Promises “a secret” instead of naming it.' });
  if (/\b(realiz|realis|discover)(es?|ing)\b|part of (him|her|them)sel[fv]|the (real|true) (topic|meaning|reason)|own ending|only (thing|one) that matters|confront(s|ing)? (his|her|their)/i.test(c.logline)) o.push({ rule: 'abstract-logline', severity: 2, where: c.title, note: 'The logline describes a lesson. Say what someone does.' });
  if (words(c.logline).length > 48) o.push({ rule: 'muddy-logline', severity: 1, where: c.title, note: 'If the idea needs this many words it isn’t clear yet.' });
  return o;
}
export function lintScript(s: Script, cast: string[] = []): Issue[] {
  const o: Issue[] = [], add = (rule: string, severity: 1 | 2 | 3, where: string, note: string) => o.push({ rule, severity, where, note }), M = s.moments, lines = M.map((m, i) => ({ ...m, i })).filter(m => m.line?.trim());
  const at = (i: number) => `Moment ${i + 1}`;
  for (const n of new Set([...cast, ...M.flatMap(m => m.who)])) for (const w of words(n)) if (STOCK_NAMES.includes(w)) add('stock-name', 2, n, `“${n}” is a name language models reach for. Choose one that belongs to this person’s place, age and family.`);
  if (TITLES.test(s.title)) add('stock-title', 1, 'Title', 'The title follows a stock pattern.');
  for (const m of lines) { const L = m.line!, n = words(L).length;
    for (const [r, c] of CLICHES) if (r.test(L)) add('cliche', 2, at(m.i), `“${c}” is a stock line.`);
    if (NOSE.test(L)) add('on-the-nose', 3, at(m.i), 'A character announces a feeling. Let them do something or talk about something else instead.');
    if (EXPO.test(L)) add('exposition', 3, at(m.i), 'Characters are telling each other what they already know, for our benefit.');
    if (n > 26) add('long-line', 2, at(m.i), `${n} words is a speech. Under 18 plays better.`);
    if ((L.match(/!/g) ?? []).length > 1) add('shouting', 1, at(m.i), 'Exclamation marks are doing the acting.'); }
  for (const [i, m] of M.entries()) { if (/\b(feels?|realizes?|thinks?|remembers?|wonders?|decides?|understands?)\b/i.test(m.action)) add('unfilmable', 2, at(i), 'The action describes a thought. A camera can only see behaviour.'); if (words(m.action).length < 5) add('thin-action', 1, at(i), 'Too little to film.'); }
  // Repetition across lines
  const seen = new Map<string, number>(); for (const m of lines) { const w = words(m.line!); for (let i = 0; i + 4 <= w.length; i++) { const k = w.slice(i, i + 4).join(' '); if (seen.has(k) && seen.get(k) !== m.i) { add('repeated-dialogue', 2, at(m.i), `“${k}” already appeared in moment ${seen.get(k)! + 1}.`); break; } seen.set(k, m.i); } }
  const open = new Map<string, number>(); for (const m of lines) { const k = words(m.line!).slice(0, 2).join(' '); if (k) open.set(k, (open.get(k) ?? 0) + 1); } for (const [k, n] of open) if (n >= 3) add('same-opening', 1, 'Dialogue', `${n} lines start “${k}…”.`);
  if (lines.length >= 5) { const L = lines.map(m => words(m.line!).length), av = L.reduce((a, b) => a + b, 0) / L.length, sd = Math.sqrt(L.reduce((a, b) => a + (b - av) ** 2, 0) / L.length); if (sd < 1.8) add('flat-rhythm', 1, 'Dialogue', 'Every line is about the same length. People interrupt, trail off, and answer in one word.'); }
  // Two people should not sound like one writer
  const by = new Map<string, Set<string>>(); for (const m of lines) { const k = m.speaker ?? '?'; const q = by.get(k) ?? new Set(); words(m.line!).filter(w => !STOP.has(w)).forEach(w => q.add(w)); by.set(k, q); }
  const v = [...by].filter(([, q]) => q.size >= 6); for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) { const I = [...v[i][1]].filter(w => v[j][1].has(w)).length, r = I / Math.min(v[i][1].size, v[j][1].size); if (r > .45) add('same-voice', 2, `${v[i][0]} and ${v[j][0]}`, 'They use the same words. Give each a different way of dodging the point.'); }
  // Structure
  const a0 = new Set(words(M[0]?.action ?? '')), pic = M.map(m => words(m.action).filter(w => !STOP.has(w))); for (let i = 1; i < pic.length; i++) { const p = new Set(pic[i - 1]), I = pic[i].filter(w => p.has(w)).length; if (pic[i].length > 4 && I / pic[i].length > .7) add('static-scene', 2, at(i), 'Nothing changed since the previous moment. Cut it or make something happen.'); }
  if (!s.hook || words(s.hook).length < 4 || (a0.has('establishing') || /^(wide|a wide|establishing)/i.test(M[0]?.action ?? ''))) add('weak-hook', 3, at(0), 'It opens on scenery. Open on a problem already happening.');
  if (s.plant) { const { setup, payoff, object } = s.plant; const hit = (k: number) => { const m = M[k - 1]; return !!m && words(object).filter(w => w.length > 3 && !STOP.has(w)).some(w => (m.action + ' ' + (m.line ?? '') + ' ' + (m.shows ?? '')).toLowerCase().includes(w.replace(/s$/, ''))); }; if (setup >= payoff) add('plant', 3, object, 'The payoff comes before the setup.'); else { if (!hit(setup)) add('plant', 2, at(setup - 1), `“${object}” is meant to be planted here but never appears.`); if (!hit(payoff)) add('plant', 3, at(payoff - 1), `“${object}” is meant to pay off here but never appears.`); } }
  for (const [i, m] of M.entries()) { if (m.speaker && m.line && !m.who.some(w => w.toLowerCase() === m.speaker!.toLowerCase()) && !/narrat|voice|phone|radio|off/i.test(m.speaker + (m.delivery ?? ''))) add('absent-speaker', 3, at(i), `${m.speaker} speaks but isn’t in the shot.`); if (cast.length) for (const w of m.who) if (!cast.some(c => c.toLowerCase() === w.toLowerCase())) add('unknown-character', 3, at(i), `${w} isn’t in the cast.`); }
  if (lines.length === M.length && M.length > 4) add('no-silence', 2, 'Structure', 'Every moment has a line. Let at least one important beat play without words.');
  if (new Set(M.map(m => m.place.toLowerCase())).size > 4) add('scattered', 1, 'Structure', 'Too many places for this length. Two or three will feel richer.');
  const lw = words(M.at(-1)?.line ?? ''); if (lw.length && /\b(always|forever|love|hope|together|home|believe)\b/.test(lw.join(' ')) && lw.length > 7) add('moral', 2, at(M.length - 1), 'The last line explains the theme. End on an image or an unfinished gesture.');
  return o;
}
/** 100 is clean. Weights are steep so three serious problems is a fail, not a B. */
export const lintScore = (l: Issue[]) => Math.max(0, 100 - l.reduce((a, i) => a + [0, 4, 9, 18][i.severity], 0));
export const brief = (l: Issue[], n = 10) => [...l].sort((a, b) => b.severity - a.severity).slice(0, n).map(i => `- ${i.where}: ${i.note}`).join('\n');
