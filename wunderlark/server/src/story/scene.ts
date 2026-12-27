import { z } from 'zod'; import { Moment } from './craft.ts'; import { PARTS } from './movie.ts';
/** One scene of a longer film. The conversation comes first in the answer, so the staging is built round what people say and not the other way about. */
export const sceneFor = (cast: string[], n: number) => z.object({
  they_talk_about: z.string().max(120).describe('the small ordinary thing they are talking about while the real thing goes unsaid'),
  talk: z.array(z.object({ speaker: z.enum(cast as [string, ...string[]]), line: z.string().max(130).describe('exactly what they say out loud') })).max(n).describe('the conversation on its own; empty if nobody speaks'),
  moments: z.array(Moment.extend({ who: z.array(z.enum(cast as [string, ...string[]])).max(3).describe('who is in the picture; empty for a shot of an object'), speaker: z.enum(['', ...cast]).describe('empty if silent'), line: z.string().max(130).describe('a line from the talk, word for word; empty if silent') })).min(n).max(n) });
export type Scene = z.infer<ReturnType<typeof sceneFor>>;
export const scenePrompt = (o: { spine: any; parts: any[]; i: number; cast: any[]; before: Scene[]; n: number; fix?: string[] }) => { const p = o.parts[o.i], last = o.before.at(-1), said = o.before.flatMap(s => s.moments.filter(m => m.line).map(m => m.line)).slice(-10); return [
  { role: 'system' as const, content: 'You write films people finish and tell a friend about. People in your films talk like people: they answer each other, they dodge, they are funny without trying. You never explain what a story means.' },
  { role: 'user' as const, content: `${o.spine.title}: ${o.spine.logline}
What has really been going on: ${o.spine.truth}
The detail that gives it away: ${o.spine.detail}

People:
${o.cast.map(q => `- ${q.name}, ${q.age}, ${q.role}. Wants: ${q.want}. Talks: ${q.speech}`).join('\n')}

The whole film:
${o.parts.map((q, k) => `${k + 1}. ${q.happens}`).join('\n')}

Write scene ${o.i + 1} of ${PARTS.length}, in this place: ${p.place}.
What happens: ${p.happens}
What we know by the end that we didn’t before: ${p.new_thing}
Last thing seen or heard: ${p.cuts_on}
${last ? `The scene before ended with: ${last.moments.at(-1)!.action}\n` : ''}${said.length ? `Already said, so don’t say it again: ${said.map(l => `“${l}”`).join(' ')}\n` : ''}
First write the talk. Every line answers the one before it or dodges it. Plain words, under 14 of them, one or two short sentences. Nobody says what they feel, sums up the story or tells somebody a thing they both know.${o.i < 6 ? ' Nobody says the secret yet; we may see it.' : ''} If nobody would speak here, leave it empty.
Then stage it as exactly ${o.n} moments.
- One moment is one shot of three to seven seconds. Say what we see somebody do, in one or two short sentences. No camera directions, no moods.
- Put each line of the talk into one moment, in order, word for word. At least one moment has no line.
- A stranger who missed the last scene can tell who these people are to each other.
- The last moment is the last thing seen above.${o.fix?.length ? `\n\nYour last try had these faults. Mend them:\n${o.fix.slice(0, 5).map(f => '- ' + f).join('\n')}` : ''}` }]; };
