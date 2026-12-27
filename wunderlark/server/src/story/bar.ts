import { z } from 'zod';
/**
 * What a ten looks like. Each critic answers five plain questions with proof from the script, two points each, and code adds them up.
 * A small model asked for "a score out of ten" gives a mood; asked whether something is there, and where, it gives an answer.
 * The writers are shown the same questions, so they know what they're aiming at.
 */
export const BAR = {
  viewer: [
    ['hook', 'Does the first moment show somebody doing something odd, wrong or risky, so you want to know why?'],
    ['clear', 'After one viewing, could you tell a friend who these people are to each other and what one of them is up to?'],
    ['laugh', 'Is there one line or action that is actually funny or actually hurts?'],
    ['lean', 'Does every moment give you something new, so nothing could be cut?'],
    ['send', 'Does it end on something you would want to tell somebody about?'] ],
  dramatist: [
    ['want', 'Is the main character up to something specific, and quite unlike how they present themselves?'],
    ['reason', 'Does the script itself, in words or action, let us know why they do it?'],
    ['cause', 'Does each moment happen because of the one before it?'],
    ['turn', 'Does something somebody has kept to themselves come out, and does it change what we thought was going on?'],
    ['ending', 'Does the last moment make you see the first one differently?'] ],
  original: [
    ['only_here', 'Is there a detail that could only belong to this story, not to any other?'],
    ['subtext', 'Do people avoid saying what they feel or what the story means?'],
    ['voices', 'With the names covered, could you tell who is speaking?'],
    ['fresh', 'Is it free of lines you have heard in other films?'],
    ['surprise', 'Would the turn or the ending surprise somebody who only knew the set-up?'] ],
} satisfies Record<string, [string, string][]>;
export type Critic = keyof typeof BAR;
const Answer = z.object({ proof: z.string().max(180).describe('quote the words or moment that prove it, or say what is missing'), yes: z.boolean(), fix: z.string().max(180).describe('if no: one change that could be filmed. If yes: empty') });
export const barFor = (k: Critic) => z.object(Object.fromEntries(BAR[k].map(([id]) => [id, Answer])) as Record<string, typeof Answer>);
export const barPrompt = (k: Critic, lens: string, text: string) => [{ role: 'system' as const, content: `${lens}\nAnswer each question from the script alone. Find the proof first, then decide. If you can’t quote proof, the answer is no. Don’t be kind and don’t be cruel.` }, { role: 'user' as const, content: `${text}\n\nQuestions:\n${BAR[k].map(([id, q]) => `${id}: ${q}`).join('\n')}` }];
export const barScore = (a: Record<string, { yes: boolean }>) => Object.values(a).filter(x => x.yes).length * 2;
/** The grid a studio script reader fills in, worked out from the same answers. */
export const GRID = { Premise: ['hook', 'only_here', 'send'], Plot: ['cause', 'turn', 'lean', 'ending'], Character: ['want', 'reason', 'clear'], Dialogue: ['subtext', 'voices', 'laugh'], Originality: ['fresh', 'surprise'] } as const;
export type Verdict = 'Recommend' | 'Consider' | 'Pass';
/** Readers recommend very little. One missing essential (we don't know who, why, or what turns) is a Pass however good the rest is. */
export function coverage(all: Record<string, { yes: boolean }>) { const ok = (q: string) => !!all[q]?.yes, yes = Object.values(BAR).flat().filter(([q]) => ok(q)).length, essential = ['clear', 'reason', 'turn'].every(ok); return { grid: Object.fromEntries(Object.entries(GRID).map(([g, q]) => [g, Math.round(q.filter(ok).length / q.length * 10)])), yes, verdict: (!essential || yes < 9 ? 'Pass' : yes >= 13 ? 'Recommend' : 'Consider') as Verdict }; }
/** The same bar, told to the writers. */
export const AIM = `The film is judged on these. Every one should be a clear yes:\n${Object.values(BAR).flat().map(([, q]) => `- ${q}`).join('\n')}`;

/** Asked five at once in a critic's voice, a small model picks a mood and answers to match. So: one question, no persona, one yes and one no to steer by. */
const SHOW: Record<string, [string, string]> = {
  hook: ['a man locks his own front door and climbs in through the window', 'a woman looks out at the rain'],
  clear: ['she calls him Dad and hides his car keys', 'two people talk about “that night” and we never learn which'],
  laugh: ['“I’ve told the dog you’re a vet.”', '“Life is funny sometimes.”'],
  lean: ['each scene adds a fact or an event we didn’t have', 'two scenes in a row where he looks at the photo'],
  send: ['she posts the letter to herself', 'they smile and look at the sea'],
  want: ['a man who says he hates company keeps ringing the wrong number on purpose', 'a man thinks about the past'],
  reason: ['three plates laid for one person tell us he’s lonely, though nobody says so', 'he lies and nothing hints at why'],
  cause: ['she finds the receipt, so she goes to the shop', 'and then it is Thursday'],
  turn: ['it comes out that the neighbour has been winning on purpose to let him pay', 'somebody arrives and is kind'],
  ending: ['the first scene’s slammed door turns out to have been a signal', 'they go home'],
  only_here: ['a lollipop man who salutes hearses', 'a box of old letters'],
  subtext: ['“You’ve left your coat.” “So I have.”', '“I’m scared of losing you.”'],
  voices: ['one talks in short orders, the other never finishes a sentence', 'both sound like a greetings card'],
  fresh: ['“He folds towels like he’s hiding something.”', '“We’re not so different, you and I.”'],
  surprise: ['the burglar turns out to be returning things', 'the sad man cheers up'] };
export const barAsk = (q: string, id: string, text: string) => [{ role: 'system' as const, content: 'You check one thing about a film script. Things can be shown rather than said; count what a viewer would work out. Most scripts manage some of these and miss others.' }, { role: 'user' as const, content: `${text}\n\nQuestion: ${q}\nA yes looks like: ${SHOW[id][0]}\nA no looks like: ${SHOW[id][1]}\n\nQuote the part of the script that comes closest, then decide.` }];
export const BarAnswer = Answer;
