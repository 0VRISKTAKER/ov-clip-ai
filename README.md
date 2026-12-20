# OV CLIP AI

An iPhone-first AI clipping studio project. The repository contains a local-browser prototype, a Cloudflare API/orchestration scaffold, and a separately deployed Render media processor.

## Product direction

OV CLIP AI is being built toward a complete creator workflow: authorized video import, audio/video understanding, semantic clip discovery, editable timeline, animated captions, smart reframing, brand kits, verified MP4 rendering, approvals and supported publishing integrations.

## Current honest status

- The PWA has a local Whisper/FFmpeg prototype. It requires real-device validation and Safari must remain open during processing.
- Clip ranking is transcript-based heuristic scoring, not full multimodal understanding.
- worker/ contains D1/R2/Queue orchestration, authenticated processor callbacks and private clip delivery. The Cloudflare Worker is not yet deployed with its required resources and secrets.
- processor/ contains a containerized FFmpeg + faster-whisper CPU processor. The Render service ov-clip-ai-processor is deployed and its health endpoint responds, but R2 credentials, callback secrets and a real job run have not been configured or verified.
- The PWA cloud workflow is wired to the Worker and Render processor in source. The latest branch adds automatic, short-lived guest sessions and per-session upload/job ownership; this branch still needs deployment and end-to-end validation. The browser never needs the server API token.
- Link imports now go through the backend instead of Safari, but direct-file import still requires an explicit `IMPORT_HOSTS` allowlist. Official creator-authorized YouTube/Twitch/Kick/TikTok/Instagram source adapters are not implemented. No platform access controls are bypassed.
- Current backend ranking is transcript heuristic, captions now use word-level karaoke highlighting in the cloud processor, and framing is center crop/pad. There is no timeline editor, animated caption system, visual subject tracking or publishing integration yet.
- No feature is considered production-ready until it has passed end-to-end testing on an iPhone and produced a verified playable output.

## Repository map

- index.html, app.js, style.css, sw.js: iPhone PWA
- worker/: API/orchestration Worker, D1 schema and deployment notes
- processor/: CPU video-processing service
- docs/PRODUCT_SPEC.md: required product capabilities and acceptance criteria
- docs/ARCHITECTURE.md: system boundaries and processing contract
- docs/DELIVERY_STATUS.md: current implementation status

## Hosting reality

GitHub Pages serves the PWA only. Long-running jobs, authenticated source imports, durable project storage and reliable background rendering require backend services. The Render processor is deployed but is not connected to Cloudflare storage or the queue yet. See worker/README.md and processor/README.md before deployment. Never commit API tokens or provider secrets.
