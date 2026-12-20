# Delivery status

Updated: 2026-12-20

| Capability | Status |
|---|---|
| iPhone-first PWA | Existing mobile web app; Pages deployment must be verified after merge. |
| Automatic guest access | Implemented in Worker source; no API key entry in the normal app flow. Requires current Worker deployment and end-to-end verification. |
| Large resumable uploads | Multipart upload flow implemented in the app and Worker; practical limits depend on storage, processor capacity and device/network reliability. |
| Direct video-file URL import | Backend import with host allowlisting, HTTPS redirect revalidation, declared-size checks and guest quotas. Platform watch-page connectors are not included. |
| Cloud job orchestration | Worker uses D1/R2/Queue and forwards jobs to the Render processor; verify on the live deployment. |
| Speech transcription | Faster-Whisper in the processor with word timestamps. |
| Moment selection | Transcript heuristics plus coarse FFmpeg scene-change signals. Not multimodal visual understanding and not a guaranteed virality prediction. |
| Clip rendering | FFmpeg MP4 rendering with loudness normalization and burned-in captions. Requires real-device end-to-end validation. |
| Caption controls | Bold, classic and minimal themes; top, center and bottom placement. Settings are validated by the API and passed into ASS rendering. |
| Output formats | Vertical 9:16, square 1:1 and landscape 16:9. |
| Clip review | Preview, approve, caption sidecar download and MP4 export controls are present. Verify trim/export behavior before calling the editor production-ready. |
| Official platform imports | YouTube, Twitch, Kick, TikTok and Instagram creator-authorized adapters are not implemented. |
| Visual AI / subject tracking | Not implemented. No claims of face, object, action or speaker tracking. |
| Full timeline editor | Not implemented. |
| Social publishing / analytics | Not implemented. |

## Product UX direction

Keep the primary path to three steps: choose a source, choose a few basic output settings, and tap **Find my best clips**. Optional moment type, caption theme, caption placement and crop focal controls live under **More options**. Secrets and processor configuration stay server-side; ordinary users should never be asked to paste API tokens.

## Release gate

A feature is not considered complete until the full path works on a real iPhone with a representative source and produces a verified output. Passing CI or a health endpoint alone is not proof that video processing works end to end. Cloudflare Worker deployment and Render processor configuration must be checked independently after merging.
