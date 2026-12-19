# OV CLIP AI

An iPhone-first AI clipping studio project. The repository currently contains a local-browser prototype and the first backend orchestration scaffold.

## Product direction

OV CLIP AI is being built toward a complete creator workflow: authorized video import, audio/video understanding, semantic clip discovery, editable timeline, animated captions, smart reframing, brand kits, verified MP4 rendering, approvals and supported publishing integrations.

## Current honest status

- The PWA has a local Whisper/FFmpeg prototype on the repair branch.
- Clip ranking is transcript-based heuristic scoring, not yet full multimodal understanding.
- The backend in `worker/` includes D1/R2/Queue orchestration, authenticated processor callbacks and private clip delivery.
- `processor/` now contains a containerized FFmpeg + faster-whisper CPU processor that transcribes uploads, ranks transcript-based candidates and renders MP4 clips. It still needs deployment and real-device validation.
- The backend is not deployed and does not itself render or analyze video. A secure sign-in flow and a separate media processor are still required.
- YouTube, Twitch and Kick page URL ingestion is not implemented. Only creator-authorized platform integrations that comply with platform terms can be added; direct video-file URLs are a separate limited path.
- No feature is considered production-ready until it has passed end-to-end testing on an iPhone and produced a verified playable output.

## Repository map

- `index.html`, `app.js`, `style.css`, `sw.js`: iPhone PWA
- `worker/`: API/orchestration Worker, D1 schema and deployment notes
- `docs/PRODUCT_SPEC.md`: required product capabilities and acceptance criteria
- `docs/ARCHITECTURE.md`: system boundaries and processing contract
- `docs/DELIVERY_STATUS.md`: current implementation status

## Hosting reality

GitHub Pages serves the PWA only. Long-running jobs, authenticated source imports, durable project storage and reliable background rendering require backend services. See [worker/README.md](worker/README.md) before deploying; never commit API tokens or provider secrets.
