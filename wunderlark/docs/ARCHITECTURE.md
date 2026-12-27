# Architecture

One server does all the work. The Windows app carries it inside. The iPhone app and any browser connect to it.

```
Windows app (Electron) ── starts ──► Studio server (Node, SQLite) ◄── Wi-Fi or HTTPS ── iPhone app (SwiftUI)
        └── shows the web interface ◄──────────┤
                                               ├── llama.cpp            writing, talking
                                               ├── stable-diffusion.cpp pictures, motion
                                               ├── ONNX Runtime         voices, hearing, checks
                                               └── ffmpeg               editing, sound, export
```

## Folders

| Folder | What's in it |
|---|---|
| `server/src/production` | The engine, the crew and what each of them does |
| `server/src/story` | Craft rules, slop checks, story cards |
| `server/src/ai` | Model catalogue, downloads, and one file per kind of model |
| `server/src/render` | Timeline to video, synthesised score and effects, lip sync |
| `server/src/social` | Feeds, rooms, moderation |
| `server/src/trends` | Public signals with their sources and dates |
| `web/` | The desktop interface, React |
| `desktop/` | The Windows shell and installer |
| `ios/` | The iPhone app |

## How a film gets made

A production is a graph of tasks stored in SQLite. The engine starts any task whose inputs are finished, retries failures three times with growing gaps, and writes down everything. If the computer is switched off mid-film, it carries on at the next start.

| # | Step | Who | Output |
|---|---|---|---|
| 1 | Read public signals | Trend Researcher | Topics with source and date |
| 2 | Find the tension under them | Research Analyst | Human themes |
| 3 | Pitch four stories from dealt cards | Screenwriter | Loglines |
| 4 | Three critics score blind. Weak sets are turned down | Creative Director | One concept, or back to 3 |
| 5 | Treatment and cast | Screenwriter, Character Designer | Reusable characters |
| 6 | Give each a voice | Casting Director | Voices that don't clash |
| 7 | Script, critique, rewrite | Screenwriter, Story Editor | Script |
| 8 | Check against canon | Continuity | Fixes |
| 9 | Sign off, or wait for you | Creative Director | Locked script |
| 10 | World, shots, light | Director, Cinematographer | Shot list and prompts |
| 11 | Pictures, movement, lines, lips | Cinematographer and others | Media per shot |
| 12 | Score, effects, edit, captions | Composer, Sound, Editor | A timeline you can open |
| 13 | Render and inspect | Quality | Film, or reshoots |
| 14 | Poster, thumbnail, vertical teaser | Creative Director | Ready to post |

Each frame is checked for safety and for whether it shows what the script asked. Bad ones are shot again.

A reshoot marks one task stale, and only what depends on it runs again.

## Decisions worth knowing

- **One heavy model at a time.** A queue shares the machine, so talking to a character can go ahead of a film.
- **The script is forced to a schema.** The model can't return something the next step can't read.
- **Media links are signed and expire.** Private media can't be guessed or passed around for long.
- **The timeline is the source of truth.** The film, the desktop editor and the phone editor all read the same document. Saves carry a revision number, so two devices can't overwrite each other.
- **Models are replaceable.** Point Settings at any OpenAI-compatible server and the writing goes there.

## Security

Passwords use scrypt. Session tokens are stored only as hashes. Web sessions use HttpOnly, SameSite=Strict cookies plus an origin check. Sign-in and generation are rate limited. Uploads are identified by their contents, not their names. The server listens only on the local machine until the owner turns on phone access. Every query on private data checks its owner, and tests try to break that.
