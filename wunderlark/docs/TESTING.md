# Testing

Last updated 27 December 2026. This page says what each check proves, and what it doesn't.

## Run them

```
npm run typecheck
npm test            # units, API, and a whole film
npm run test:e2e    # the web app in a real browser (needs npm run build:web and Playwright)
npm run demo        # a studio full of sample people and films, for trying the apps
```

## What runs on every push

| Where | What it does |
|---|---|
| Ubuntu | Every test, including the web app in a browser |
| Windows | Every server test |
| Container | Builds the hosted version, starts it, checks it answers |
| Windows installer | Installs it like a person would, starts it, exports a video, uninstalls it |
| Mac (iPhone app) | Builds the app, runs it in a simulator against the demo studio, taps through it, makes an unsigned device build |

## What is real and what is a stand-in

The tests swap the AI models for instant stand-ins, because the real ones take hours without a graphics card. Everything else is real: the database, accounts, files, video and sound rendering, the editor and the apps.

So the tests prove the machinery. They don't prove a story is good. Real-model results are written down below, by hand.

## Real models, run by hand on 4 processor cores with no graphics card

| Check | Result |
|---|---|
| Speech, then listening back to it | "You forgot your mirrors again." came back word for word |
| Five pitches from the 9B writer | Four made sense, one didn't. A person judged them |
| Story check against its premise | Caught a script that had flipped the character's reason |
| One script with the new writing step | A readable six-moment scene in 293 seconds. Its set-up was still muddled |
| Server restarted in the middle of a film | The film carried on with its finished steps kept |

## Not proven yet

- A complete film made only by the real models.
- Cloning your own voice with the real voice model.
- Speed on a graphics card.
- The iPhone app on a physical iPhone. That needs an Apple account to sign it.
