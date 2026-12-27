# Wunderlark brand

**The idea.** A lark is a songbird that sings in the morning, and a thing you do for the fun of it. *Wunder* is wonder. The product is a studio you go into on a whim and leave with a film.

## Name

Use "Wunderlark", one word, one capital. A film made here is "a lark". The main button says "Go on a lark". Don't use "wunder" on its own.

### Conflict check, 26 December 2026

| Looked at | Result |
|---|---|
| wunderlark .com .app .ai .tv .io .studio | Unregistered in RDAP on that day. **Not bought**, because that costs money |
| App Store | No app with this exact name |
| Nearby marks | WUNDERFLIX (video software, 2022 filing, WunderFlix GmbH), WUNDERLOOM, WUNDERLABEL, WUNDERKIND |
| Social handles | YouTube @wunderlark looked free. X, TikTok and Instagram answers were inconclusive |

This is a first look, not legal clearance. **WUNDERFLIX is the one to put in front of a trademark lawyer**, since it covers video software. Fallback names already screened: Larkola, Vaudello, Velvetlot, Harlequa.

## Mark

A W that is a bird: tail, wing, breast and head, with a beak that reads as a play button.

- Files: `logo/mark-*`, `logo/lockup-*`, `logo/wordmark-*`. All outlines, no font needed.
- Keep clear space of one beak on every side. Smallest size: 16 px for the mark, 90 px wide for the lockup.
- Ink on Yolk is the first choice. Ink on Paper and Paper on Ink also work.
- Don't stretch, outline, tilt or recolour it, or add a shadow. The only time it moves is the loading hop.

## Colour

| Name | Hex | Use |
|---|---|---|
| Yolk | `#FFCF24` | The brand, and the one main action on a screen. Text on it is always Ink |
| Ink | `#111315` | Text. The dark theme's background |
| Paper | `#F6F6F3` | The light theme's background |
| Dusk | `#4C5FE8` | Links, focus, selection. `#93A0FF` on dark |

Ink on Yolk is about 12:1. Never put white or Paper text on Yolk.

## Type

Bricolage Grotesque for titles, tight and heavy. Hanken Grotesk for everything else. iPhone uses Bricolage for titles and the system font for text, so it follows the person's text size. Both are SIL OFL and bundled.

## Motion

Quick and springy, never decorative. Loading is the lark hopping. The splash is Yolk with the mark in the middle, on both Windows and iPhone. When Reduce Motion is on, nothing hops.

## Voice

Plain, warm, a bit dry. Say what happened and what to do next. "We couldn't hear anything in that." No exclamation marks, no "oops", no "magic".

## Icons

`icons/icon.ico` for Windows (16 to 256 px). `ios/Wunderlark/Assets.xcassets/AppIcon.appiconset` for iPhone: light, dark and tinted. Regenerate with `node brand/gen.mjs && node brand/raster.mjs && python brand/wordmark.py`.
