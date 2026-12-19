# OV CLIP AI media processor

Containerized CPU processor using FFmpeg and faster-whisper. It downloads source media from private R2 storage, transcribes it with word timestamps, ranks transcript-derived candidate moments, renders the requested number of MP4 clips in the selected aspect ratio, uploads outputs to R2 and calls the Worker completion endpoint.

## Required environment

Set these exact names in the Render service:

- `PROCESSOR_TOKEN`: bearer token used by the Cloudflare Queue consumer.
- `PROCESSOR_CALLBACK_URL`: base URL of the deployed Worker, for example `https://YOUR-WORKER.workers.dev`.
- `PROCESSOR_CALLBACK_TOKEN`: independent bearer token accepted by the Worker callback route.
- `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`: S3-compatible Cloudflare R2 access.

Optional controls: `WHISPER_MODEL` (default `base`), `FFMPEG_PRESET` (default `veryfast`), and `MAX_CONCURRENT_JOBS` (default `1`).

The `/health` response reports `configured: true` only when all seven required settings are present. It does not verify that the credentials can access the bucket; a real upload-and-process test is still required.

## Run

Copy `.env.example` to `.env`, fill the credentials, then run `docker compose up --build`. Expose the service only behind HTTPS and a firewall or private network. Set the Worker's `PROCESSOR_URL` and `PROCESSOR_TOKEN` secrets to this service's endpoint and matching token.

## Current quality boundary

This is the first real processing path, not OpusClip parity. Candidate ranking is transcript heuristic, not multimodal visual understanding. Vertical framing is center-crop, not face/speaker tracking. Captions use word-level karaoke highlighting from Whisper timestamps, with a segment-text fallback when word timing is unavailable. There is no timeline editor, social publishing or platform-specific authenticated import adapter yet. CPU inference and video rendering can be slow and require persistent compute/storage. Do not run this publicly without authentication, rate limits, isolated job workers, disk quotas and monitoring.


## Moment ranking and visual signal

The processor ranks timestamped transcript windows using speech coverage, transcript hooks, punctuation, overlap suppression, and optional style signals for funny, story, hype, and educational moments. It also samples approximately one frame per second with FFmpeg's scene detector and adds a small capped score bonus for scene changes inside a candidate. This is only a coarse visual-interest signal: it does not identify people, objects, gameplay events, facial expressions, or semantic visual context. Scene detection is best-effort and is skipped if the detector times out or cannot run.

Rendered clips now use FFmpeg loudness normalization before AAC encoding. Center crop/pad is used for aspect ratios; face tracking and subject-aware reframing are not implemented.
