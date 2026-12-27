# Known issues

**Needs the owner**
- The Windows installer isn't signed, so SmartScreen warns.
- The iPhone app isn't signed. It needs an Apple Developer account before it can go to TestFlight or the App Store.
- iPhone notifications arrive while the app is open or when iOS lets it refresh in the background. Instant push needs Apple's service, which needs the same account.

**Not as good as we'd like**
- No measurements on a graphics card. Times there are unknown.
- Lip sync bends the mouth in 2D. It can look wrong in profile or when a hand covers the mouth.
- Hands, small text and crowds go wrong in open image models. The checks catch some of it.
- The 4B writer is uneven. Senior writers is better and slower.
- Voices are English only.

**Limits by design or for now**
- On iPhone, voice in rooms is hold-to-talk. Open microphones work on the desktop.
- Making a copy of your own voice has never been run with the real model. The consent check around it is tested with a stand-in.
- Reddit blocks data centres and may block some homes. YouTube trends need your own free key. The others need nothing.
- Each studio is its own network. People on different studios don't see each other.
- An iPhone reaches a home studio on the same Wi-Fi, or through a private network such as Tailscale.

- **Intel Macs can’t run the studio’s own AI.** The model library has no build for them. The server starts and the iPhone app can connect, but voices, hearing and picture checks need Windows, Linux or an Apple silicon Mac.
