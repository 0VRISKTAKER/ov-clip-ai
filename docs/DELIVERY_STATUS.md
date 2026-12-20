# Delivery status

Updated: 2026-12-19

| Capability | Status |
|---|---|
| iPhone PWA shell | Existing prototype; live GitHub Pages site is unchanged |
| Local speech transcription | Prototype on the PWA path; requires real-device validation |
| Transcript-based clip ranking | Heuristic prototype with hook, speech-density, overlap and requested-style scoring; not multimodal intelligence |
| Coarse visual scene-change signal | Implemented in processor using FFmpeg sampled-frame scene detection; adds a bounded ranking signal, not object/face/action understanding |
| Local FFmpeg export | Prototype; requires real-device validation |
| Local timestamped caption sidecars | PWA can export clip-aligned SRT files from the Whisper transcript; separate from burned-in processor captions |
| Local clip review and trim | Generated candidates expose editable start/end boundaries before export |
| Local aspect-ratio export | PWA supports vertical 9:16, square 1:1 and landscape 16:9 FFmpeg presets |
| Manual focal-point reframing | PWA and processor accept horizontal/vertical focal-point controls for vertical and square crops; no automatic face tracking |
| Cloud clip rendering audio | FFmpeg loudness normalization is now applied before AAC encoding; end-to-end output still unverified |
| Direct video-file URL intake | App now routes link imports to the backend; direct-file hosts still require `IMPORT_HOSTS` allowlisting and real testing |
| YouTube/Twitch/Kick authenticated imports | Not implemented; official creator-authorized source adapters are still required |
| Cloud API and job orchestration | Worker source is connected to D1/R2/Queue; latest guest-session changes require Worker deployment and a real end-to-end test |
| Secure end-user authentication | Automatic guest-session implementation added on feature branch; 30-day session tokens, per-session upload/job ownership, 5 uploads per day (300 GiB total), and 5 processing jobs per day; deployment and security testing pending |
| CPU FFmpeg + Whisper processor | Render service is deployed and its /health endpoint returns HTTP 200; storage credentials, callback configuration and real job execution are not configured or end-to-end tested |
| Multimodal moment analysis | Not implemented; current ranking combines transcript heuristics with coarse scene-change counts only |
| Timeline editor | Not implemented |
| Animated word-highlight captions | Implemented in the processor using Whisper word timestamps and ASS karaoke rendering; selectable bold/classic/minimal themes and top/center/bottom placement added; real rendered output still needs end-to-end verification |
| Subject tracking and smart reframing | Not implemented; processor uses center crop/pad |
| Production publishing integrations | Not implemented |

## Deployment notes

The media processor is deployed as the Render web service `ov-clip-ai-processor` in the development branch. Its health endpoint is passing. It is not yet connected to Cloudflare D1, R2, Queues or the Worker API, and its health response should report `configured: false` until the required secrets and storage settings are supplied. The PWA currently uses its separate local-browser processing path and is not wired to this cloud processor. Recent development-branch changes also add bounded scene-change sampling to candidate scoring, strict UUID validation for uploaded object keys, and downloadable clip-aligned SRT caption files in the local PWA. These changes are not live on the main-branch site.

A feature is not considered complete until the full path works on a real iPhone with a representative source and produces a verified output. A successful health check is not a successful video-processing test.
