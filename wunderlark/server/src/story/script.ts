import { z } from 'zod'; import { ScriptS, Moment } from './craft.ts';
/** The brief for a shooting script. Kept apart from the pipeline so it can be tried against a real model on its own. */

/** Names come from a closed list, so the writer can't invent a third person or misspell one. */
export const scriptFor = (cast: string[], n: number) => ScriptS.extend({ moments: z.array(Moment.extend({ who: z.array(z.enum(cast as [string, ...string[]])).max(3).describe('who is in the picture; empty for a shot of an object'), speaker: z.enum(['', ...cast]).describe('empty if silent') })).min(n).max(n) });

/** Written for Wunderlark. A small model learns more from one finished script than from twenty rules. */
const EXAMPLE = `Premise: a driving examiner fails the same woman every week because their test is the only conversation he has. Then: it turns out she passed months ago, somewhere else.
1. [Test car, day] Desmond & Yewande: She parks. It is perfect, a full metre from the kerb. He writes on his clipboard. (we see: the clipboard)
   Desmond (not looking up): “You clipped the kerb.”
2. [Test car, day] Yewande: She opens her door, looks at the empty metre of road, and shuts the door again. (we see: the gap)
3. [Test centre desk, day] Desmond & Yewande: He slides her the fail slip. Two paper cups of tea are already poured. (we see: two cups)
   Yewande (picking one up): “Same time Tuesday, then.”
4. [Test car, day] Desmond & Yewande: She reverses with one hand. His pen has not touched the form. (we see: the blank form)
   Desmond (dry): “Mirrors.”
5. [Test car, day] Desmond & Yewande: He signs a pass certificate and holds it out. She doesn’t take it. She shows him the one already in her purse. (we see: the old certificate)
   Yewande (gently): “March. In Leeds.”
6. [Test centre desk, day] Desmond & Yewande: Next Tuesday. She comes in with no car keys and sits down. He pours the second cup. (we see: two cups)`;

export function scriptBrief(o: { story: string; premise?: string; n: number }) {
  return `${o.story}
${o.premise ? `\nThe premise everything must stay true to: ${o.premise}\nIf anything above says otherwise, the premise wins.\n` : ''}
Here is a finished script by someone else, to show the standard. Notice that people talk about tea and kerbs, never about being lonely. Notice that each moment changes something. Don’t reuse its story, objects or lines.

${EXAMPLE}

Now write yours, as exactly ${o.n} moments.
- One moment is one shot of three to eight seconds. Say what we see happen, in one or two short plain sentences. No camera directions, no moods, no “reflection”, no “silence”.
- Moment 1 shows them already doing the thing they shouldn’t. By moment 3 a stranger knows why.
- Lines are what a real person would say in that room: short, ordinary, a bit sideways. Under 12 words. Nobody explains the plot or says what they feel. At least two moments have no line.
- One or two places. The planted object is in an early moment and matters near the end.
- The last moment is something somebody does.`;
}

export const ActorS = z.object({ lines: z.array(z.object({ moment: z.number().int().min(1).max(14), line: z.string().max(140) })).max(14) });
export const actorPrompt = (p: { name: string; age: number; role: string; hides: string; speech: string }, script: string) => [
  { role: 'system' as const, content: `You are an actor playing ${p.name}, ${p.age}, ${p.role}. You know something the others don’t: ${p.hides} You talk like this: ${p.speech}` },
  { role: 'user' as const, content: `${script}\n\nGo over only ${p.name}’s lines. Say each one the way this person would really say it in that room: shorter if you can, never explaining, never naming a feeling. It must still answer what was just said and still make sense to a stranger. If a line is already right, give it back unchanged. Under 12 words each.` }];
