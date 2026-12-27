# How others turn an idea into a film

Captured 27 December 2026 with REA 7.2.0, public pages only, signed out. Cantina's support site refused automated visits, so nothing from it is used here.

| Product | What its page shows | What we take from it |
|---|---|---|
| [LTX Studio](https://ltx.studio/platform/script-to-video) | Pulls characters, objects and places out of the script as reusable "Elements", then shows the shot breakdown for review | We already keep characters. Places deserve the same treatment |
| [Storyboarder.ai](https://storyboarder.ai/) | One picture of a place becomes a fixed reference with several camera angles | Reuse the first good frame of a room as the reference for later shots there |
| [Saga](https://writeonsaga.com/) | Idea, characters, script, storyboard, sound, edit in one place, with microdramas in seasons | Confirms the all-in-one shape. Ours adds rejection and critics |
| [Katalist](https://www.katalist.ai/) | Says you see every shot before you pay | Our script review does this. A storyboard review could too |
| [Showrunner](https://www.showrunnerstudio.com/) | Nearly every show has a Remix button | Worth adding: start from somebody's film, with their permission |
| [Cantina on the App Store](https://apps.apple.com/us/app/cantina/id1018368216) | iPhone, free, 18+, 4.8 stars from 156K ratings, number 13 in Photo & Video, 900 MB | People want this on a phone, and 18+ is normal for it |

## What research says about writing

- [HoLLMwood](https://arxiv.org/abs/2406.11683) (EMNLP Findings 2024): one model writes, one edits, and others play the characters. Its tests found that both the editing and the acting improved the script.
- [FilmAgent](https://arxiv.org/abs/2501.12909): critique, correct, verify. Its authors report fewer invented details and better scripts.

Neither tested models as small as ours, so we test each step on the real model ourselves.

**What we changed because of this:** after the script is approved by the critics, each character now goes over their own lines in their own voice.

## Checking our own release

REA's `audit-release-exposure` ran on the real Windows installer.

| Found | Fixed |
|---|---|
| Another program could run the app as a plain script host or attach a debugger | Those switches are now off, and the app checks its own code hasn't been altered |
| Source maps and type files from other packages | No longer shipped |
| A credential marker in `ffmpeg-static/install.js` | An expired public download link from 2020 in a comment. The file is no longer shipped |
