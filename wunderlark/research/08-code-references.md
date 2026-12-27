# Open-source code we studied

Read on 27 December 2026. Imported with REA 7.2.0 (`import-reference-source`, which marks a source tree as reference only), then read by hand. No code or prompt text was copied. Everything in Wunderlark is written from scratch.

Closed products (Cantina, Character.AI, Runway and the rest) were only looked at through their public pages. We don't take their apps apart.

| Project | Licence | Version read |
|---|---|---|
| [ViMax](https://github.com/HKUDS/ViMax), story to video with a crew of agents | MIT | `6deb711`, 25 December 2026 |
| [Dramatron](https://github.com/google-deepmind/dramatron), scripts from a one-line story | Apache-2.0 | `2e7c36a`, 17 July 2024 |

## What we learned

| Idea | Where | What we did |
|---|---|---|
| A close-up is drawn from the wider shot it sits inside, so the room matches | ViMax `camera_image_generator.py` | We draw each place once, empty, and give that picture to every shot there. Empty, so nobody in it gets copied into the next shot |
| Say who is on which side, and which way they face | ViMax `storyboard_artist.py` | Each person keeps one side of the frame for a whole scene. Our code decides, not the model |
| Choose references for each shot, never more than needed | ViMax `reference_image_selector.py` | People first, then the place. Close-ups of an object get neither. A place seen once gets no picture |
| Compare several versions of a frame and keep the best | ViMax `best_image_selector.py` | Not copied: without a graphics card it would multiply the wait. We check each frame and reshoot it once if it's wrong |
| Write in layers, each one fed the one before | Dramatron `generate_scenes`, `generate_dialog` | We already do. New: the outline is now checked against the original idea before anybody writes a scene |
| Teach with a worked example, not rules | Dramatron's prompt prefixes | We reached the same answer from our own trials |
| Notice when the model repeats itself | Dramatron `detect_loop` | Our script rules already look for repeated lines |

## Where we differ

ViMax sends its writing and pictures to online services. Ours run on the owner's own computer, so every step has to work with much smaller models, and code decides anything code can decide.
