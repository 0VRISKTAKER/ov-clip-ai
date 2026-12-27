# Technical feasibility

The question was whether a whole film pipeline can run for $0 on a person's own computer. It can. Speed depends on the graphics card.

## Measured here

On a 4-core cloud Xeon at 2.1 GHz with 16 GB of memory and **no graphics card**. This is close to the worst case.

| Job | Model | Result |
|---|---|---|
| Structured writing step | Qwen3.5 4B, 4-bit | 2 to 4 minutes |
| One picture, 832×480 | FLUX.2 klein 4B, 4-bit | 8 to 9 minutes |
| 33 frames of motion, 640×384 | Wan 2.2 TI2V 5B Turbo, 4 steps | 13 minutes 39 seconds |
| A spoken line | Kokoro 82M | Faster than real time |
| Hearing a line back | Whisper base | Correct on the round trip |
| 9-second render with sound | ffmpeg | 22.5 seconds |

With a recent 8 GB or larger graphics card these should be many times faster. **We have not measured that**, because no such machine was available, so the app doesn't promise a time.

## Choices

| Need | Picked | Why |
|---|---|---|
| Language | llama.cpp with Qwen3.5 4B | Apache-2.0, runs in 4 GB, can be forced to follow a schema. Any OpenAI-compatible server can replace it |
| Pictures | stable-diffusion.cpp with FLUX.2 klein | Takes reference images, which is what keeps a face the same between shots |
| Motion | Wan 2.2 5B | Best openly licensed option that fits consumer cards |
| Voices | Kokoro | Good, tiny, and gives timings for lips and captions |
| Own voice | Chatterbox | MIT. Locked behind a consent phrase spoken at the time |
| Score and effects | Written by us in code | No open music model had both a clear commercial licence and a size that fits |
| Database | SQLite | One file, no server to run |

## Limits we accept

- A 4B writer is uneven. That's why three critics, rule checks and a director that can say no sit around it. A bigger model writes better, and Settings can point to one.
- Without a graphics card, at most three shots in a film get generated motion. Others are stills with real camera moves, and are labelled that way.
- Lip sync reshapes the mouth in 2D. It suits medium shots and falls apart in profile.
