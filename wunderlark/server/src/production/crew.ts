import type { Aspect } from '../ai/diffusion.ts';
/** The company. Each member owns named steps in the graph; the engine calls them, and what they produce is a file, a record or a decision, not a description of one. */
export const CREW: Record<string, { does: string; steps: string[] }> = {
  'Creative Director': { does: 'Greenlights or rejects concepts, approves the script, signs off the film', steps: ['greenlight', 'approve', 'deliver'] },
  'Trend Researcher': { does: 'Pulls live public signals and measures momentum', steps: ['trends'] },
  'Research Analyst': { does: 'Finds the human tension under a trend', steps: ['insight'] },
  Screenwriter: { does: 'Pitches concepts, writes and rewrites the script', steps: ['spine', 'parts', 'pitch', 'treatment', 'script', 'scenes', 'rewrite'] },
  'Story Editor': { does: 'Runs the slop rules and three independent critics', steps: ['review'] },
  'Character Designer': { does: 'Turns the cast into reusable characters with portraits', steps: ['cast', 'portrait'] },
  'Casting Director': { does: 'Gives every role a distinct voice', steps: ['voices'] },
  Director: { does: 'Breaks the script into shots and picks the moments that must move', steps: ['shots'] },
  Cinematographer: { does: 'Lens, light, composition, camera move; exposes every frame', steps: ['camera', 'plate', 'frame', 'clip'] },
  'Production Designer': { does: 'Designs places, palette and props that stay the same between shots', steps: ['world'] },
  'Voice Director': { does: 'Records dialogue and checks it is intelligible', steps: ['line'] },
  'Sound Designer': { does: 'Composes the score and builds ambience and effects', steps: ['sound'] },
  'Video Editor': { does: 'Syncs lips, assembles the timeline, renders', steps: ['sync', 'edit', 'render', 'episodes'] },
  'Continuity Supervisor': { does: 'Checks faces, places and props between shots; records canon', steps: ['continuity', 'framecheck', 'canon'] },
  'Quality Control Director': { does: 'Measures the finished file and orders fixes', steps: ['qc'] },
};
export interface Shot { id: string; n: number; part?: number; same?: string; place: string; time: string; who: string[]; action: string; shows: string; speaker: string; line: string; delivery: string; size: string; angle: string; move: string; light: string; hero: boolean; ambience: string; effect: string; transition: string; seconds: number; image_prompt: string; motion_prompt: string; seed: number; frame?: string; clip?: string; voice?: string; voiceSeconds?: number; visemes?: any[]; synced?: string; moving?: 'generated' | 'camera'; check?: any; retakes?: number }
export interface Brief { idea?: string; genre?: string; mood?: string; aspect: Aspect; length: 'short' | 'standard' | 'long' | 'movie'; motion: 'auto' | 'all' | 'key' | 'none'; useTrends: boolean; geo?: string; cast?: string[]; review: boolean; format?: 'film' | 'series'; style?: string; quick?: boolean }
export const LENGTHS = { short: { moments: 6, words: 'under 40 seconds' }, standard: { moments: 9, words: 'about a minute' }, long: { moments: 13, words: 'about two minutes' }, movie: { moments: 40, words: 'three to five minutes' } };
/** Eight scenes of five shots: long enough for a story with a middle, short enough to film overnight on a modest computer. */
export const MOVIE = { moments: 5 };
