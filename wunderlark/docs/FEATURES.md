# What works

**Tested** means an automated test or a real run proved it. **Partial** means it works with a limit worth knowing. **Not proven** means the code is there but hasn't been shown to work. **Blocked** needs the owner.

Tests use stand-ins for the AI models so they finish quickly. "Real models" means it also ran with the actual ones.

## Characters
| Feature | State |
|---|---|
| Describe someone in a sentence and get a full character | Tested, real models |
| Portrait, look, wardrobe, voice, private instructions | Tested, real models |
| Memory across conversations, with view, edit, erase and off | Tested, real models |
| Relationships between characters | Tested |
| Characters talking to each other in rooms | Tested |
| Your own voice, with a consent phrase | Not proven with the real model. The consent check is tested |

## Pictures and video
| Feature | State |
|---|---|
| Text to picture, with reference pictures | Tested, real models |
| Picture to video | Tested, real models |
| Storyboards, posters, thumbnails | Tested |
| Lip sync | Partial. 2D, best in medium shots |
| Several characters in a shot | Tested |
| Captions, SRT export | Tested |
| 16:9, 9:16, 1:1, 4:5, up to 1080p | Tested |
| Reshoot one shot, re-record one line | Tested |

## The one-press film
| Feature | State |
|---|---|
| Trends with sources and dates | Tested, live. Partial: Reddit refused our address, YouTube needs a free key |
| Pitches, blind critics, rejection, greenlight | Tested, real models |
| Script, rewrites, continuity, approval | See [TESTING.md](TESTING.md) |
| Filming, sound, score, edit, quality checks | See [TESTING.md](TESTING.md) |
| Retry, pause, resume, surviving a crash | Tested, including a hard kill |
| Learning your taste from what you keep and reject | Tested with stand-ins |

## Editor
| Feature | State |
|---|---|
| Multi-track timeline: split, trim, move, ripple, snap | Tested |
| Undo, autosave, version history, conflict handling | Tested |
| Voiceover, text, music, effects, transitions, colour looks | Tested |
| Camera moves and picture adjustments | Tested |
| Export presets | Tested |

## Social and rooms
| Feature | State |
|---|---|
| Accounts, profiles, follow, search, feeds, trending | Tested |
| Likes, comments, sharing, collections, direct messages, notifications | Tested |
| Shows, seasons of episodes, universes with canon | Tested |
| Report, block, moderation queue, automatic hiding | Tested |
| Public and private rooms, invites, AI guests, scheduled events | Tested |
| Live voice between people | Desktop: connection setup tested, call between two real computers not proven. iPhone: hold to talk |

## Apps
| Feature | State |
|---|---|
| Windows installer: install, run, make, export, remove | Tested on Windows in CI |
| Windows signing | Blocked. Needs a certificate |
| iPhone app | See [TESTING.md](TESTING.md) |
| TestFlight, App Store, push while closed | Blocked. Needs an Apple Developer account |
| Self-hosting in a container | See [TESTING.md](TESTING.md) |

## Safety
| Feature | State |
|---|---|
| Adults only, for people and characters | Tested. It's a declaration, not an ID check |
| Refusing sexual content about minors, and impersonation of real people | Tested |
| Checking generated pictures | Tested, real models |
| Marking films as AI-made, on screen and in the file | Tested |
| Private data stays private, rate limits, signed media links | Tested |
| Download everything, delete everything | Tested |
