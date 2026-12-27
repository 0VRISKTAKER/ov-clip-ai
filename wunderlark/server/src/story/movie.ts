import { z } from 'zod';
/**
 * A whole feature's story, planned as eight parts. The same plan makes two things: a three to five minute film (a scene per part),
 * or a series (an episode per part, each cutting on its question). The jobs are fixed in code; the writer fills them in.
 */
export const PARTS = [
  ['The pretence', 'We meet the lead keeping up something that isn’t true. It’s funny, and we see what it costs.'],
  ['The knock', 'Somebody or something arrives that the pretence can’t survive for long.'],
  ['All in', 'The lead makes the pretence bigger instead of dropping it. There’s no going back now.'],
  ['It works', 'For a while it goes better than they hoped. The best fun in the story. They start to need the other person.'],
  ['The floor opens', 'We learn something that means we had the story wrong. The lead doesn’t know it yet, or can’t say it.'],
  ['The squeeze', 'Keeping it up now hurts somebody they care about.'],
  ['Out in the open', 'The secret comes out in the worst place, through the small detail planted at the start. They lose the person.'],
  ['The plain thing', 'The lead does the simple honest thing they couldn’t do in part one. The first scene now means something else.'],
] as const;
export const Spine = z.object({
  title: z.string().max(50).describe('a plain thing from the story'), logline: z.string().max(260).describe('who, what they do, why, and what goes wrong'),
  lead: z.string().max(140).describe('name, age, job, and how they present themselves'), really: z.string().max(140).describe('what they’re actually like or up to, the opposite of how they present themselves'),
  want: z.string().max(140), other: z.string().max(140).describe('name, age, job of the person who changes everything'),
  secret: z.string().max(180).describe('what the other person has known all along, and the kind reason they kept quiet'), detail: z.string().max(100).describe('the odd small thing seen in part one that proves the secret in part seven'),
  truth: z.string().max(260).describe('what has actually been going on the whole time, told plainly from the beginning, keeping straight who did what to whom'),
  first_image: z.string().max(120), last_image: z.string().max(120).describe('the first image again, changed by something the lead chooses to do') });
export const spinePrompt = (o: { does: string; until: string; genre: string }) => [
  { role: 'system' as const, content: 'You plan feature films that are funny first and moving second. You talk plainly. You never explain what a story means.' },
  { role: 'user' as const, content: `Plan a feature film: ${o.genre}.\nStart from this. What happens: ${o.does}\nThen: ${o.until}\n\nThis has to carry a whole film, so go further than the premise: decide what the lead really wants, who turns up, and what that person has quietly known all along.\nAn example of the size of it, not to be reused: a driving examiner fails the same woman every week for company. She passed months ago in another town and kept coming, because she knew his tests were being shut down and he’d have nobody. (Don’t reuse the job, the people, the secret or anything else in that example.)\nTwo or three adults carry it. Everything can be filmed in the same two or three ordinary places. It has to be possible in real life: nothing magic, no ghosts who turn out to be real, nobody hurt for a laugh. The problem starts small enough that a stranger could say it in one sentence and take a side. No real people, brands, songs or films.` }];
export const Part = z.object({ happens: z.string().max(260).describe('what we see, in two plain sentences, naming who does what'), place: z.string().max(60), new_thing: z.string().max(140).describe('what we know at the end that we didn’t at the start'), cuts_on: z.string().max(140).describe('the last thing seen or said, which leaves a question open') });
export const partPrompt = (s: z.infer<typeof Spine>, i: number, before: z.infer<typeof Part>[]) => [
  { role: 'system' as const, content: 'You plan feature films that are funny first and moving second. You talk plainly. Something changes in every scene.' },
  { role: 'user' as const, content: `${s.title}: ${s.logline}\nLead: ${s.lead}\nReally: ${s.really}\nWants: ${s.want}\nOther: ${s.other}\nSecret (nobody says it before part 7): ${s.secret}\nWhat has really been going on: ${s.truth}\nDetail: ${s.detail}\nFirst image: ${s.first_image}\nLast image: ${s.last_image}\n\n${before.length ? `So far:\n${before.map((p, k) => `${k + 1}. ${p.happens} (Last thing seen: ${p.cuts_on})`).join('\n')}\n\n` : ''}Now part ${i + 1} of 8. What it has to do: ${PARTS[i][1]}\n${i ? 'It happens because of what just happened. Answer the question the last part left open, then open a new one. Don’t repeat what we already know.' : 'Start in the middle of something odd.'}${i === 0 ? ' Show the detail without drawing attention to it.' : ''}${i === 7 ? ' The lead does something kind that costs them something, and the other person is there to see it. Finish on the last image. Leave no question open.' : ''}` }];
