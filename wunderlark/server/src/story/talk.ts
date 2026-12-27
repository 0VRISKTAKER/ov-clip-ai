import { z } from 'zod';
/** People first: the conversation is written on its own, tested on somebody who can only hear it, and staged afterwards. */
export const talkFor = (cast: string[], n: number) => z.object({
  secret: z.string().max(160).describe('what the second person has known all along and not said, and why they kept it to themselves'),
  proof: z.string().max(120).describe('the exact odd detail that proves it: a date, a habit, a joke, a thing in a pocket'),
  must_hear: z.array(z.string().max(120)).min(2).max(3).describe('the plain facts a stranger needs, such as who somebody is to somebody else'),
  lines: z.array(z.object({ speaker: z.enum(cast as [string, ...string[]]), line: z.string().max(130).describe('exactly what they say out loud') })).min(n).max(n) });
export type Talk = { secret?: string; proof?: string; must_hear: string[]; lines: { speaker: string; line: string }[] };

const EXAMPLE = `Premise: a driving examiner fails the same woman every week because their test is the only conversation he has. Then: it turns out she passed months ago, somewhere else.
Secret: she passed months ago and kept coming back, because she likes the tea and him.
Proof: March, in Leeds.
Facts a stranger must hear: he is her examiner; he keeps failing her; she already passed.
Desmond: You clipped the kerb. That's a fail.
Yewande: That's eleven, Desmond. The other examiners say nobody's ever had eleven.
Desmond: The other examiners don't do Tuesdays.
Yewande: No. They don't bring two teas either.
Desmond: Same time next week, then?
Yewande: I passed in March. In Leeds. Same time next week.`;

export const talkPrompt = (o: { premise: string; cast: { name: string; age: number; role: string; speech: string; hides: string }[]; why: string; turn: string; n: number; angle?: string }) => [
  { role: 'system' as const, content: 'You write dialogue for short films. People in your films talk like people: they answer each other, they are funny without trying, and they give away more than they mean to.' },
  { role: 'user' as const, content: `Here is a finished conversation by someone else, to show the standard. Don’t reuse its story or lines.

${EXAMPLE}

Now yours.
Premise: ${o.premise}
Why they do it: ${o.why}
What turns it round: ${o.turn}
People:
${o.cast.map(p => `- ${p.name}, ${p.age}, ${p.role}. Talks: ${p.speech}`).join('\n')}

First decide the secret and its proof. The best short films turn on something one person has been quietly keeping back, usually out of kindness, and once it’s out the beginning means something else. Then list the facts a stranger must hear. Then write exactly ${o.n} lines of talk.
- Someone listening with their eyes shut must be able to follow all of it. Say who people are to each other in passing, the way we do: “your dad”, “my eleventh test”.
- Every line answers the one before it, or dodges it.
- If somebody is said to be funny, we hear the actual funny thing. If there’s a secret, we hear it slip.
- Plain words. One or two short sentences a line. Nobody talks about feelings, memories, truth or silence.
- The secret comes out in the second half, through the proof, said lightly, by the person who kept it. Nobody explains it.
- The first line already sounds slightly wrong, for a reason we only understand at the end.
- The turn lands in the second half. The last line makes us see the first line differently.${o.angle ? `\n- ${o.angle}` : ''}` }];
export const TAKES = ['Make it as funny as it can honestly be.', 'Make it as tender as it can be without anybody saying anything tender.', 'Make it as plain as an overheard conversation on a bus.'];

/** A listener who knows nothing. What they can't work out, an audience can't either. */
export const Heard = z.object({ who_are_they: z.string().max(140), what_is_one_of_them_doing: z.string().max(160), why: z.string().max(160), what_changes: z.string().max(160), confusing_line: z.string().max(140).describe('copy the one line that made least sense, or leave empty') });
export const heardPrompt = (t: Talk) => [{ role: 'system' as const, content: 'You overheard this conversation and know nothing else about it. Say only what you could work out from the words. If you can’t tell, write “can’t tell”. Don’t be generous.' }, { role: 'user' as const, content: t.lines.map(l => `${l.speaker}: ${l.line}`).join('\n') }];
export const Got = z.object({ understood_who: z.boolean(), understood_what: z.boolean(), understood_why: z.boolean(), understood_turn: z.boolean(), natural: z.number().min(1).max(10).describe('does it sound like real people'), would_send: z.number().min(1).max(10).describe('would you send it to a friend'), fix: z.string().max(220).describe('the single change that would help most') });
export const gotPrompt = (premise: string, why: string, t: Talk, h: z.infer<typeof Heard>) => [{ role: 'system' as const, content: 'You are a strict script editor. Compare what a listener understood with what the story is. An answer that is vague or “can’t tell” means they did not understand.' }, { role: 'user' as const, content: `The story: ${premise}\nWhy: ${why}\n\nThe conversation:\n${t.lines.map(l => `${l.speaker}: ${l.line}`).join('\n')}\n\nThe listener understood:\nWho: ${h.who_are_they}\nWhat: ${h.what_is_one_of_them_doing}\nWhy: ${h.why}\nWhat changes: ${h.what_changes}\nConfusing: ${h.confusing_line || 'nothing'}` }];
export const talkScore = (g: z.infer<typeof Got>) => [g.understood_who, g.understood_what, g.understood_why, g.understood_turn].filter(Boolean).length * 5 + g.natural + g.would_send;
