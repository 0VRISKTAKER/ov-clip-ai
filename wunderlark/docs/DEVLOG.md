# Development log

**26 December 2026**
- Looked at nine competitors with REA. Two refused automated visits and were left alone.
- Named the company after checking domains, the App Store and nearby trademarks. Drew the bird.
- Chose local models and measured each on a machine with no graphics card, so the worst case is known.
- Built the studio server, story engine and renderer.

**27 December 2026**
- Desktop interface, tests, then the Windows app. Installing the real installer in CI found that it left out the server's native packages. Running from source would never have shown that.
- The story engine turned down its own first three pitches on the first real run. Good.
- It also failed because the model kept calling people Silas. Stock names are now replaced instead of retried.
- Wrote the iPhone app in SwiftUI, with its own navigation and a filmstrip editor instead of a shrunken timeline.
- Browser tests found that a room message typed before the connection opened was lost. It now stays in the box.
- The first greenlit idea scored 9.5 and made no sense when read aloud. Two fixes: the pitch brief now asks for plain actions a camera can see, and a stronger 9B writing model is available as a pack.
