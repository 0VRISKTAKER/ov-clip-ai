import { z } from 'zod'; import type { Concept } from './craft.ts';
/** The brief for a single pitch. Kept apart from the pipeline so it can be tried against a real model on its own. */
export const ANGLES = ['Find the funniest honest version of it.', 'Find the version that would make somebody ring their mother.', 'Find the strangest version that still makes complete sense.'];
export function pitchPrompt(o: { words: string; genre: string; about?: string; idea?: string; angle?: string; lost?: string; seed: { does: string; until: string }; feeling?: string }) {
  const task = o.idea
    ? `Here is the idea you must serve: ${o.idea}\n${o.angle}\nDecide who is in it, what they do that they shouldn’t, why we’d forgive them, and how somebody else changes the game.`
    : `Here is your premise.\nWhat happens: ${o.seed.does}\nThen: ${o.seed.until}\n\nKeep all of that: the person, what they do, the reason, and the reversal. Your job is the rest: exact details, how it plays out in front of a camera, and what they do last.${o.lost ? `\nYour last attempt changed the premise: ${o.lost} Put it back.` : ''}`;
  return [
    { role: 'system' as const, content: 'You write short films that people finish and send to a friend. You talk plainly, like someone telling a true story in a pub. Short sentences, ordinary words. You never explain what a story means.' },
    { role: 'user' as const, content: `Work out one short film: ${o.genre}, ${o.words}.\n\n${task}\n${o.feeling ? `\nA feeling that’s around at the moment, if it fits: ${o.feeling}\n` : ''}${o.about ? `\n${o.about}` : ''}
An example of the standard, not to be reused. “A driving examiner has failed the same woman eleven times, because their Tuesday tests are the only conversation he has. Today she stops making mistakes.” He fails her for a kerb she never touched. She asks to book the next one.

Rules:
- One to three adults speak. At most three places. No crowds, no stunts, no magic.
- Everything can be seen or heard. Nobody “realizes” or “discovers” anything.
- The last thing we see is somebody doing something for somebody else, or failing to.
- The logline says who, what they do, why, and what goes wrong. A stranger must understand it the first time.
- No real songs, films, books, brands or famous people. If one matters, make it up and give it a name.
- The title is a plain thing from the story.` },
  ];
}

/** Small models flip reasons round ("so he'll visit" becomes "so he'll stop visiting"). One cheap question catches it. */
export const Faithful = z.object({ reason_in_premise: z.string().max(160), reason_in_story: z.string().max(160), same_reason: z.boolean(), same_reversal: z.boolean(), what_changed: z.string().max(180).describe('empty if nothing') });
export const faithfulPrompt = (seed: { does: string; until: string }, x: Concept) => [{ role: 'system' as const, content: 'You compare a premise with a story built from it. Details may differ. The reason somebody does the thing, and the event that turns it round, may not.' }, { role: 'user' as const, content: `Premise: ${seed.does}\nThen: ${seed.until}\n\nStory: ${x.logline}\nWhat they want: ${x.want}\nWhy they do it: ${x.why}\nTurn: ${x.turn}` }];

/** The same slip happens one step later: beats that quietly undo the point of the story, or props with a history nobody asked for. */
export const StaysTrue = z.object({ why_they_do_it: z.string().max(160), last_beat_means: z.string().max(160), last_beat_fits_the_reason: z.boolean(), object_belongs: z.boolean().describe('true if the object is already part of the premise or the place, false if it brings in a new backstory'), fix: z.string().max(200).describe('empty if both are true') });
export const staysTruePrompt = (premise: string, x: Concept, t: { beats: string[]; plant: string }) => [{ role: 'system' as const, content: 'You are a script editor. You check that an outline still tells the story it was given. The last beat has to pay off the reason the main character did it, never cancel it.' }, { role: 'user' as const, content: `Premise: ${premise || x.logline}\nWhy they do it: ${x.why}\nHow it should end: ${x.ending}\n\nOutline:\n${t.beats.map((b, i) => `${i + 1}. ${b}`).join('\n')}\nThe object it turns on: ${t.plant}` }];
