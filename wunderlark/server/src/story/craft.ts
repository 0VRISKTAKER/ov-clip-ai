import { z } from 'zod';
/** Craft guidance in our own words. Kept short on purpose: small local models follow six sharp rules better than sixty vague ones. */
export const CRAFT = `You write short films people finish and send to a friend.
- Start in the middle of a problem. The first image must raise a question.
- One person wants one specific, visible thing. Something specific is in the way. They pay a price for it.
- People rarely say what they mean. They change the subject, joke, or talk about an object. Never let anyone name their feeling.
- Plant one ordinary object early and make it matter at the end, in a way nobody predicted but everybody accepts.
- The turn must be caused by a choice the main character made, not by coincidence.
- End on an image or gesture that changes how we see the beginning. No moral, no summary.
- Be concrete: brand of biscuit, not "food". A Tuesday, not "one day". Jobs, weather, prices.
- Names must fit the person's region, generation and family. Avoid names common in AI writing (Elena, Elara, Marcus, Sarah, Chen, Lyra, Maya, Leo, Clara).
- Never use real people, brands, songs, films or books, or existing characters and stories. If one matters, invent it.`;
export const GENRES = ['comedy', 'drama', 'mystery', 'thriller', 'science fiction', 'fantasy', 'romance', 'adventure', 'horror', 'slice of life', 'mockumentary', 'family'] as const;
/** Field order matters: the model works the story out before it sums it up, so the logline describes something that already makes sense. */
export const Concept = z.object({ who: z.string().max(200).describe('main character: age, job, where, one odd habit'), want: z.string().max(160).describe('something you could film them getting'), why: z.string().max(220).describe('the private reason they do it, so clear that a stranger would forgive them'), obstacle: z.string().max(200).describe('who or what is in the way, and why'), hook: z.string().max(220).describe('what we see in the first three seconds'), turn: z.string().max(260).describe('what they choose, and what it makes somebody else do'), ending: z.string().max(220).describe('the last action, and why it hurts or warms'), logline: z.string().max(330).describe('the whole story in one or two plain sentences, including the reason'), title: z.string().max(60), genre: z.enum(GENRES) });
export type Concept = z.infer<typeof Concept>;
export const Ranking = z.object({ ranking: z.array(z.object({ number: z.number().int().min(1).max(5), weakness: z.string().max(180), score: z.number().int().min(1).max(10) })).min(1).max(5) });
export const Person = z.object({ name: z.string().max(40), age: z.number().int().min(18).max(99), gender: z.enum(['female', 'male', 'nonbinary']), role: z.string().max(80), look: z.string().max(420).describe('face, build, skin, hair, one distinguishing mark; permanent features only'), wardrobe: z.string().max(200), personality: z.string().max(260), want: z.string().max(160), hides: z.string().max(180), speech: z.string().max(200).describe('how they talk: rhythm, vocabulary, what they avoid'), accent: z.enum(['American', 'British']), voice_tone: z.string().max(80) });
export type Person = z.infer<typeof Person>;
export const Treatment = z.object({ cast: z.array(Person).min(1).max(3), relationship: z.string().max(260), beats: z.array(z.string().max(220)).min(4).max(8), plant: z.string().max(80).describe('one small physical object already in the story, in under six words, like “a chipped blue mug”') });
export const Moment = z.object({ place: z.string().max(60), time: z.enum(['dawn', 'day', 'dusk', 'night']), who: z.array(z.string().max(40)).max(3), action: z.string().max(260).describe('only what a camera can see'), shows: z.string().max(80).describe('the key object or detail in frame'), speaker: z.string().max(40).describe('empty if silent'), line: z.string().max(170).describe('empty if silent'), delivery: z.string().max(60) });
export const ScriptS = z.object({ title: z.string().max(60), logline: z.string().max(300), hook: z.string().max(200), moments: z.array(Moment.extend({ part: z.number().int().min(1).max(8).optional() })).min(5).max(48), plant: z.object({ object: z.string().max(60), setup: z.number().int().min(1).max(48), payoff: z.number().int().min(1).max(48) }), ending: z.string().max(200), change: z.string().max(200).describe('how the main character is different') });
/** Independent critics. Each sees only the work, never the others' notes, and each cares about one thing. */
export const CRITICS = [
  { id: 'viewer', name: 'The impatient viewer', lens: 'You scroll fast and owe nobody your attention. You judge only: did the first three seconds stop you, were you ever bored, would you send it to one specific friend?' },
  { id: 'dramatist', name: 'The dramatist', lens: 'You judge cause and effect. First, for each story, ask why anybody in it does what they do. If you have to guess the reason, or the events follow only because the writer said so, score it 3 or less. Then: does the main character want something visible, does each moment force the next, is the turn caused by their choice, does the ending change the meaning of the start?' },
  { id: 'original', name: 'The seen-it-all programmer', lens: 'You have watched twelve thousand short films. You judge freshness: which parts have you seen before, which detail could only exist in this story, where is it generic?' },
] as const;
export const Review = z.object({ score: z.number().int().min(1).max(10), strongest: z.string().max(200), problems: z.array(z.object({ moment: z.number().int().min(0).max(14), problem: z.string().max(200), fix: z.string().max(200) })).max(4) });
