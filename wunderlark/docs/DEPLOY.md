# Running and releasing Wunderlark

## Windows

Run `Wunderlark-Setup-1.0.0.exe`. No administrator rights are needed. On first run, create an account, then add the packs you want in Settings, This studio:

| Pack | Download | Gives you |
|---|---|---|
| Writers' room | 2.8 GB | Conversation, scripts |
| Camera | 5.2 GB | Pictures, portraits, posters |
| Motion | 8.0 GB | Shots that move |

Until the installer is signed, Windows SmartScreen warns about an unknown publisher. See "What only the owner can do".

## iPhone

The app connects to a studio. In Wunderlark on Windows, open Settings, iPhone, turn on phone access and scan the code. Both need to be on the same network. For use away from home, run a private network such as Tailscale on both, or host the studio with HTTPS as below.

To install on your own iPhone without paying: on a Mac, `brew install xcodegen`, `cd ios && xcodegen generate`, open the project, choose your personal team under Signing, and run. Apple makes free installs expire after 7 days.

## Hosting a studio

```
cd wunderlark
docker compose -f deploy/compose.yml up -d
```

Put HTTPS in front of it. `deploy/Caddyfile` does it with a free certificate once a domain points at the machine. Then **create the first account straight away, because the first account is the administrator.**

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | 4747 | |
| `WL_HOST` | 127.0.0.1 | `0.0.0.0` accepts other devices |
| `WL_HOME` | `~/.wunderlark` | Database, media, models |
| `WL_PUBLIC_URL` | | The outside address, used in links |
| `WL_TRUST_PROXY` | | `1` behind a reverse proxy |
| `WL_OPEN_SIGNUP` | 1 | `0` stops new accounts |

Back up `WL_HOME`. Skip `models` and `engines`, which can be downloaded again.

## From source

Node 22.18 or newer.

```
npm install && npm run build
npm run dev          # http://127.0.0.1:4747
npm test             # server, rendering and timeline
npm run test:e2e     # desktop interface in a real browser
npm run demo         # a populated studio with instant stand-ins for the AI
npm run dist -w desktop   # Windows installer, on Windows
```

## What only the owner can do

| Item | Cost | Why it can't be done for you |
|---|---|---|
| Apple Developer Program | $99 a year | Needed for TestFlight, the App Store and push. Needs your identity |
| Windows code signing | From about $10 a month | Removes the SmartScreen warning. Needs your identity |
| A domain | About $12 a year | Purchase |
| Trademark review | Varies | A lawyer's job. Start with WUNDERFLIX |

### Steps for the App Store

1. Join the programme and register `app.wunderlark.ios`.
2. In `ios/project.yml`, set `DEVELOPMENT_TEAM`.
3. `xcodegen generate`, then Archive in Xcode and upload.
4. App Privacy: "Data not collected" holds only while people connect to their own studio. If you host one for others, declare what it stores.
5. Age rating: answer honestly about user-generated content. Reporting, blocking and moderation are built in, as guideline 1.2 asks.
6. Review needs a studio to connect to. Host one and give Apple a sign-in.
